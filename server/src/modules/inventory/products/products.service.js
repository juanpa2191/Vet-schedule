// Productos del inventario (ADR-0016): de cada clínica (cli_id de la sesión, ctx.cliId), con tipo,
// unidad y lotes. El stock no se guarda: es la suma de los movimientos de cada lote (decisión 5). Un
// producto no se elimina: se inactiva. Un producto que no maneja lotes tiene un lote interno.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { containsFilter, countByStatus, filtersWhere, MAX_ROWS, paginate, resolveOrderBy } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { VAT_DEFAULT } from "../../../common/utils/money.utils.js";
import { AUDITED_FIELDS, defaultTracksLots, PRODUCT_FIELDS, PRODUCT_TYPES, productLabel } from "./productsTerms.js";
import { ALERTS, decimalText, fefoSort, isExpired, matchesAlert, productStatus, toDecimal } from "../stockMovements/stockMovementsTerms.js";

const NOT_FOUND = "No se encontró el producto.";

export const PRODUCT_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ prd_name: dir }, { prd_id: "asc" }],
  type: (dir) => [{ prd_type: dir }, { prd_name: "asc" }, { prd_id: "asc" }],
  updatedAt: (dir) => [{ prd_update_at: dir }, { prd_id: "asc" }],
});

const PRODUCT_SELECT = Object.freeze({
  prd_id: true,
  prd_name: true,
  prd_type: true,
  prd_unit: true,
  prd_presentation: true,
  prd_brand: true,
  prd_code: true,
  prd_tracks_lots: true,
  prd_min_stock: true,
  prd_sale_price: true,
  prd_vat: true,
  vcn_id: true,
  sta_id: true,
  prd_update_at: true,
  updated_by_user: USER_NAME_SELECT,
  tbl_vaccines: { select: { vcn_name: true } },
});

const LOT_SELECT = Object.freeze({ plt_id: true, prd_id: true, plt_number: true, plt_expiry_date: true, plt_is_default: true });

/** Días de "por vencer" de la clínica (decisión 10) y su fecha de hoy. */
export const clinicInventoryCalendar = async (ctx, db = prisma) => {
  const clinic = await db.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_inventory_expiry_days: true } });
  return { today: await clinicToday(ctx.cliId, db), expiryDays: clinic?.cli_inventory_expiry_days ?? 60 };
};

/**
 * Stock de cada lote (Map plt_id → Decimal): suma de sus movimientos. Dentro de una transacción que
 * bloqueó el producto, `db` es el `tx` y la suma ve todo lo confirmado (ADR-0004, decisiones 3 y 4).
 */
export const lotStocks = async (db, where) => {
  const groups = await db.tbl_stock_movements.groupBy({ by: ["plt_id"], where, _sum: { smv_quantity: true } });
  return new Map(groups.map((group) => [group.plt_id, toDecimal(group._sum.smv_quantity)]));
};

/** Lotes de los productos dados, con su stock. */
export const lotsWithStock = async (db, prdIds, ctx) => {
  if (prdIds.length === 0) return [];
  const [lots, stocks] = await Promise.all([
    db.tbl_product_lots.findMany({ where: { prd_id: { in: prdIds }, tbl_products: { cli_id: ctx.cliId } }, select: LOT_SELECT }),
    lotStocks(db, { cli_id: ctx.cliId, prd_id: { in: prdIds } }),
  ]);
  return lots.map((lot) => ({ ...lot, stock: stocks.get(lot.plt_id) ?? toDecimal(0) }));
};

/** Estado (stock y alertas) de cada producto: Map prd_id → productStatus. */
const statusesOf = async (products, ctx) => {
  const { today, expiryDays } = await clinicInventoryCalendar(ctx);
  const lots = await lotsWithStock(
    prisma,
    products.map((p) => p.prd_id),
    ctx
  );
  return new Map(
    products.map((product) => [
      product.prd_id,
      productStatus({ lots: lots.filter((lot) => lot.prd_id === product.prd_id), minStock: product.prd_min_stock, today, expiryDays }),
    ])
  );
};

const searchFilter = (search) =>
  search
    ? { OR: [containsFilter("prd_name", search), containsFilter("prd_code", search), containsFilter("prd_brand", search), containsFilter("prd_presentation", search)] }
    : null;

const productDto = (row, status) => ({
  prdId: row.prd_id,
  name: row.prd_name,
  type: row.prd_type,
  unit: row.prd_unit,
  presentation: row.prd_presentation,
  brand: row.prd_brand,
  code: row.prd_code,
  tracksLots: Boolean(row.prd_tracks_lots),
  minStock: decimalText(row.prd_min_stock?.toString()),
  salePrice: decimalText(row.prd_sale_price?.toString()),
  vat: row.prd_vat,
  vaccineId: row.vcn_id,
  vaccineName: row.tbl_vaccines?.vcn_name ?? null,
  staId: row.sta_id,
  statusName: STATUS_NAMES[row.sta_id],
  updatedAt: row.prd_update_at,
  updatedByName: userFullName(row.updated_by_user),
  ...(status ?? {}),
});

const lotDto = (lot, today) => ({
  pltId: lot.plt_id,
  number: lot.plt_number,
  expiryDate: toDateOnly(lot.plt_expiry_date),
  isDefault: Boolean(lot.plt_is_default),
  stock: toDecimal(lot.stock).toFixed(2),
  expired: isExpired(lot, today),
});

/**
 * Listado con stock y alertas (decisión 10). Las alertas se calculan al leer: el filtro `alert`
 * (LOW, EXPIRING, EXPIRED) se resuelve con el estado de todos los productos de los filtros.
 */
export const paginationProducts = async ({ staId, type, alert, search, sortField, sortOrder, first, rows, page, limit }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId }, [type ? { prd_type: type } : null, searchFilter(search)]);
  const withStatus = staId ? { AND: [where, { sta_id: staId }] } : where;
  const candidates = await prisma.tbl_products.findMany({ where: withStatus, select: { prd_id: true, prd_min_stock: true } });
  const statuses = await statusesOf(candidates, ctx);
  const alertCounts = Object.fromEntries(
    Object.values(ALERTS).map((name) => [name, candidates.filter((p) => matchesAlert(statuses.get(p.prd_id), name)).length])
  );
  const finalWhere = alert ? { AND: [withStatus, { prd_id: { in: candidates.filter((p) => matchesAlert(statuses.get(p.prd_id), alert)).map((p) => p.prd_id) } }] } : withStatus;
  const orderBy = resolveOrderBy(PRODUCT_SORT_FIELDS, sortField, sortOrder, "name");
  const [result, statusCounts] = await Promise.all([
    paginate(prisma.tbl_products, { where: finalWhere, select: PRODUCT_SELECT, orderBy }, { first, rows, page, limit }),
    countByStatus(prisma.tbl_products, where),
  ]);
  return { ...result, results: result.results.map((row) => productDto(row, statuses.get(row.prd_id))), statusCounts, alertCounts };
};

/** Detalle: el producto, su estado y sus lotes (los que tienen existencias, o el interno), del que vence primero. */
export const getProduct = async (prdId, ctx) => {
  const row = await prisma.tbl_products.findFirst({ where: { prd_id: prdId, cli_id: ctx.cliId }, select: PRODUCT_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  const { today, expiryDays } = await clinicInventoryCalendar(ctx);
  const lots = await lotsWithStock(prisma, [prdId], ctx);
  const status = productStatus({ lots, minStock: row.prd_min_stock, today, expiryDays });
  const visible = fefoSort(lots.filter((lot) => lot.plt_is_default || !toDecimal(lot.stock).isZero()));
  return { ...productDto(row, status), lots: visible.map((lot) => lotDto(lot, today)) };
};

/** Indicadores del inicio: cuántos productos activos tienen cada alerta. */
export const getInventoryAlerts = async (ctx) => {
  const products = await prisma.tbl_products.findMany({ where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { prd_id: true, prd_min_stock: true } });
  const statuses = await statusesOf(products, ctx);
  return Object.fromEntries(Object.values(ALERTS).map((name) => [name, products.filter((p) => matchesAlert(statuses.get(p.prd_id), name)).length]));
};

/** Selector de productos (entradas): activos más includeId, con búsqueda en el servidor. */
export const getProductsSelect = async ({ search, type, includeId }, ctx) => {
  const rows = await prisma.tbl_products.findMany({
    where: {
      cli_id: ctx.cliId,
      AND: [...(search ? [searchFilter(search)] : []), ...(type ? [{ prd_type: type }] : []), { OR: [{ sta_id: ACTIVE_STATUS }, ...(includeId ? [{ prd_id: includeId }] : [])] }],
    },
    select: {
      prd_id: true,
      prd_name: true,
      prd_presentation: true,
      prd_unit: true,
      prd_tracks_lots: true,
      prd_type: true,
      prd_sale_price: true,
      prd_vat: true,
      sta_id: true,
    },
    orderBy: [{ prd_name: "asc" }, { prd_id: "asc" }],
    take: MAX_ROWS,
  });
  return rows.map((row) => ({
    value: row.prd_id,
    label: productLabel(row),
    unit: row.prd_unit,
    type: row.prd_type,
    tracksLots: Boolean(row.prd_tracks_lots),
    salePrice: decimalText(row.prd_sale_price?.toString()),
    vat: row.prd_vat,
    staId: row.sta_id,
  }));
};

// ---------------------------------------------------------------------------------------------
// Para la vacunación (ADR-0016, decisión 8): lotes de los productos ligados a una vacuna del catálogo.
// ---------------------------------------------------------------------------------------------

/** ¿La vacuna del catálogo tiene productos activos ligados? Entonces el lote del inventario es obligatorio. */
export const vaccineHasProducts = async (db, vcnId, ctx) =>
  (await db.tbl_products.count({ where: { cli_id: ctx.cliId, vcn_id: vcnId, prd_type: PRODUCT_TYPES.VACCINE, sta_id: ACTIVE_STATUS } })) > 0;

/** Lote con su producto, solo de la clínica; null si no existe. */
export const findLotWithProduct = (db, pltId, ctx) =>
  db.tbl_product_lots.findFirst({
    where: { plt_id: pltId, tbl_products: { cli_id: ctx.cliId } },
    select: { ...LOT_SELECT, tbl_products: { select: { prd_id: true, prd_name: true, prd_brand: true, prd_type: true, vcn_id: true, sta_id: true } } },
  });

/** Lotes con existencias y sin vencer el día `day` de los productos activos ligados a la vacuna, el que vence primero arriba. */
export const getVaccineLots = async ({ vcnId, day }, ctx) => {
  const products = await prisma.tbl_products.findMany({
    where: { cli_id: ctx.cliId, vcn_id: vcnId, prd_type: PRODUCT_TYPES.VACCINE, sta_id: ACTIVE_STATUS },
    select: { prd_id: true, prd_name: true, prd_brand: true },
  });
  const lots = (await lotsWithStock(prisma, products.map((p) => p.prd_id), ctx)).filter((lot) => toDecimal(lot.stock).greaterThan(0) && !isExpired(lot, day));
  return fefoSort(lots).map((lot) => {
    const product = products.find((p) => p.prd_id === lot.prd_id);
    return {
      value: lot.plt_id,
      label: `${product.prd_name} · lote ${lot.plt_number ?? "sin número"} · vence ${toDateOnly(lot.plt_expiry_date) ?? "—"} · ${toDecimal(lot.stock).toFixed(2)} disponibles`,
      productName: product.prd_name,
      laboratory: product.prd_brand,
      lot: lot.plt_number,
      lotExpiry: toDateOnly(lot.plt_expiry_date),
      stock: toDecimal(lot.stock).toFixed(2),
    };
  });
};

// ---------------------------------------------------------------------------------------------
// Escrituras.
// ---------------------------------------------------------------------------------------------

/** Columnas del producto desde lo que llega de la API (ya validado y saneado). */
const productColumns = (input) =>
  Object.fromEntries(
    PRODUCT_FIELDS.map(({ field, column, type }) => {
      const value = input[field];
      if (value === undefined || value === null || value === "") return [column, null];
      if (type === "quantity" || type === "money") return [column, decimalText(value)];
      if (type === "text") return [column, String(value).trim() || null];
      return [column, value];
    })
  );

/** La vacuna ligada: solo en el tipo vacuna, de la clínica y activa (ck_products_vaccine_type, FK (cli_id, vcn_id)). */
const assertVaccineLink = async (tx, columns, before, ctx) => {
  if (!columns.vcn_id) return;
  if (columns.prd_type !== PRODUCT_TYPES.VACCINE) throw httpError(400, "Solo un producto de tipo vacuna se liga a una vacuna del catálogo.");
  if (columns.vcn_id === before?.vcn_id) return;
  const vaccine = await tx.tbl_vaccines.findFirst({ where: { vcn_id: columns.vcn_id, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { vcn_id: true } });
  if (!vaccine) throw httpError(400, "La vacuna del catálogo no existe o está inactiva.");
};

/** Código y nombre únicos en la clínica, con un mensaje claro antes de llegar al índice (DEC-036). */
const assertAvailable = async (tx, columns, ctx, exceptId) => {
  const others = { cli_id: ctx.cliId, ...(exceptId ? { prd_id: { not: exceptId } } : {}) };
  if (columns.prd_code) {
    const dup = await tx.tbl_products.findFirst({ where: { ...others, prd_code: columns.prd_code }, select: { prd_name: true } });
    if (dup) throw httpError(409, `Ya existe un producto con ese código: ${dup.prd_name}.`);
  }
  const dup = await tx.tbl_products.findFirst({ where: { ...others, prd_name: columns.prd_name, prd_presentation: columns.prd_presentation }, select: { prd_id: true } });
  if (dup) throw httpError(409, "Ya existe un producto con ese nombre y esa presentación.");
};

const audit = (tx, prdId, operation, ctx, changes) => writeAudit(tx, { entity: AUDIT_ENTITIES.PRODUCT, recordId: prdId, operation, ctx, changes });

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_products",
  keyField: "prd_idempotency_key",
  hashField: "prd_idempotency_hash",
  ownerField: "prd_create_by",
  replay: (row) => ({ message: "Producto creado.", prdId: row.prd_id }),
});

/**
 * Inserta un producto activo (y su lote interno si no maneja lotes) con su bitácora, dentro de `tx`.
 * Quien llama ya validó el nombre, el código y la vacuna. Lo usan el alta y la carga desde Excel.
 */
export const insertProduct = async (tx, { columns, tracksLots }, ctx, idempotencyData = {}) => {
  const prdId = newId();
  const data = { ...columns, prd_tracks_lots: tracksLots, sta_id: ACTIVE_STATUS };
  await tx.tbl_products.create({ data: { prd_id: prdId, cli_id: ctx.cliId, ...data, ...idempotencyData, prd_create_by: ctx.useId, prd_update_by: ctx.useId } });
  // Decisión 3: un producto sin lotes guarda su stock en un lote interno.
  if (!tracksLots) await tx.tbl_product_lots.create({ data: { plt_id: newId(), prd_id: prdId, plt_is_default: true, plt_create_by: ctx.useId } });
  await audit(tx, prdId, AUDIT_OPERATIONS.CREATE, ctx, diffFields({}, data, AUDITED_FIELDS));
  return prdId;
};

const createProduct = ({ columns, tracksLots, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { ...columns, tracksLots },
    execute: (idempotencyData) =>
      withTransaction(async (tx) => {
        await assertVaccineLink(tx, columns, null, ctx);
        await assertAvailable(tx, columns, ctx);
        const prdId = await insertProduct(tx, { columns, tracksLots }, ctx, idempotencyData);
        return { message: "Producto creado.", prdId };
      }),
  });

const updateProduct = ({ prdId, columns, tracksLots, ctx }) =>
  withLockedTransaction(
    { PRODUCTO: prdId },
    async (tx) => {
      const before = await tx.tbl_products.findFirst({ where: { prd_id: prdId, cli_id: ctx.cliId } });
      if (!before) throw notFound(NOT_FOUND);
      if (tracksLots !== undefined && tracksLots !== null && Boolean(tracksLots) !== Boolean(before.prd_tracks_lots)) {
        throw httpError(400, "Si el producto maneja lotes no se cambia después de crearlo.");
      }
      if (columns.prd_unit !== before.prd_unit && (await tx.tbl_stock_movements.count({ where: { cli_id: ctx.cliId, prd_id: prdId } })) > 0) {
        throw httpError(400, "La unidad no se cambia cuando el producto ya tiene movimientos.");
      }
      await assertVaccineLink(tx, columns, before, ctx);
      await assertAvailable(tx, columns, ctx, prdId);
      // Los Decimal de la BD se comparan con el mismo texto canónico ("10.00") que llega de la API.
      const comparable = { ...before, prd_min_stock: decimalText(before.prd_min_stock?.toString()), prd_sale_price: decimalText(before.prd_sale_price?.toString()) };
      const changes = diffFields(comparable, columns, AUDITED_FIELDS);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_products.update({ where: { prd_id: prdId }, data: { ...columns, prd_update_by: ctx.useId } });
      await audit(tx, prdId, AUDIT_OPERATIONS.UPDATE, ctx, changes);
      return { message: "Producto actualizado." };
    },
    { idempotent: true }
  );

/** Crea (prdId ausente) o edita un producto. Si maneja lotes se decide al crearlo (por defecto, según el tipo). */
export const saveProduct = ({ prdId, tracksLots, ctx, idempotencyKey, ...input }) => {
  const columns = productColumns(input);
  if (prdId) {
    // Editar sin elegir IVA conserva el guardado (clientes anteriores a ADR-0017 no lo envían).
    if (columns.prd_vat === null) delete columns.prd_vat;
    return updateProduct({ prdId, columns, tracksLots, ctx });
  }
  // Sin IVA elegido, el de la mayoría de los productos (ADR-0017, decisión 3); lo define el contador.
  columns.prd_vat ??= VAT_DEFAULT;
  const tracks = tracksLots === undefined || tracksLots === null ? defaultTracksLots(columns.prd_type) : Boolean(tracksLots);
  return createProduct({ columns, tracksLots: tracks, ctx, idempotencyKey });
};

/** Activa o inactiva. Un producto inactivo no recibe entradas ni se ofrece para vacunar; su stock puede salir. */
export const changeProductStatus = ({ prdId, staId, ctx }) =>
  withLockedTransaction(
    { PRODUCTO: prdId },
    async (tx) => {
      const before = await tx.tbl_products.findFirst({ where: { prd_id: prdId, cli_id: ctx.cliId } });
      if (!before) throw notFound(NOT_FOUND);
      if (before.sta_id === staId) return { message: "El producto ya tenía ese estado." };
      await tx.tbl_products.update({ where: { prd_id: prdId }, data: { sta_id: staId, prd_update_by: ctx.useId } });
      await audit(tx, prdId, AUDIT_OPERATIONS.CHANGE_STATUS, ctx, diffFields(before, { sta_id: staId }, AUDITED_FIELDS));
      return { message: staId === ACTIVE_STATUS ? "Producto activado." : "Producto inactivado." };
    },
    { idempotent: true }
  );
