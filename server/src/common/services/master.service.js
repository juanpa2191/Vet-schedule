// Patrón de catálogos (DEC-020): un catálogo se declara con defineMaster y obtiene su service con
// createMasterService. Rutas y validación salen de la misma config (masterRouter.utils.js,
// masterValidation.utils.js). La config es la lista blanca: solo se filtra, ordena y guarda lo declarado.
//
// Config:
//   model, idColumn, idField, prefix       tbl_species, spe_id, speId, spe
//   lockEntity                             entidad de LOCK_ORDER (DEC-019: catálogos al final)
//   entity, plural                         segmentos de las rutas: get_<entity>, pagination_<plural>
//   label, labelPlural, feminine           textos de los mensajes ("especie", "especies", true)
//   permissions                            entrada de PERMISSIONS (view, create, edit, delete, changeStatus)
//   clinicScoped                           true: cli_id de la sesión en lecturas, escrituras y unicidad (ADR-0005)
//   fields: [{ field, column, label, type: "text" | "int" | "reference" | "money" | "code", required, maxLength, min, max,
//              options (lista de códigos de un campo "code"),
//              unique, filter, sortable, editable, reference: { model, idColumn, lockEntity, relation,
//              labelColumn, label } }]
//   uniqueScope: ["spe_id"]                columnas que acotan la unicidad (además de la clínica)
//   selectLabel                            columna que se muestra en el selector
//   selectFilters: ["speId"]               campos reference por los que se puede acotar el selector; con
//                                          `emptyMatchesAll: true` en el campo, un registro sin valor sale con
//                                          cualquier filtro (vacuna sin especie = para todas)
//   defaultSort                            campo de orden por defecto
//   dependents: [{ model, column, label }] quién usa el registro; bloquean eliminar (DEC-020)
//   audit: { entity } | null               bitácora funcional opcional (por defecto, técnica)
import { prisma } from "../configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, STATUS_NAMES } from "../constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "./transaction.service.js";
import { runIdempotent } from "./idempotency.service.js";
import { AUDIT_OPERATIONS, diffFields, writeAudit } from "./audit.service.js";
import { countByStatus, filtersWhere, MAX_ROWS, paginate, resolveOrderBy, containsFilter, idFilter } from "../utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../utils/user.utils.js";
import { httpError, notFound } from "../utils/httpError.utils.js";
import { newId } from "../utils/id.utils.js";
import { optionalMoneyText } from "../utils/money.utils.js";

const FIELD_TYPES = new Set(["text", "int", "reference", "money", "code"]);
const REQUIRED_KEYS = ["model", "idColumn", "idField", "prefix", "lockEntity", "entity", "plural", "label", "labelPlural", "permissions", "fields", "selectLabel"];

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Valida y congela la config. Un error de config detiene el arranque, no una petición. */
export const defineMaster = (config) => {
  const missing = REQUIRED_KEYS.filter((key) => config[key] === undefined);
  if (missing.length) throw new Error(`defineMaster(${config.model ?? "?"}): faltan ${missing.join(", ")}.`);
  for (const field of config.fields) {
    if (!FIELD_TYPES.has(field.type ?? "text")) throw new Error(`defineMaster(${config.model}): tipo inválido en ${field.field}.`);
    if (field.type === "reference" && !field.reference?.model) throw new Error(`defineMaster(${config.model}): ${field.field} necesita reference.`);
    if (field.type === "code" && !field.options?.length) throw new Error(`defineMaster(${config.model}): ${field.field} necesita options.`);
  }
  const unknownScope = (config.uniqueScope ?? []).filter((column) => !config.fields.some((f) => f.column === column));
  if (unknownScope.length) throw new Error(`defineMaster(${config.model}): uniqueScope sin campo: ${unknownScope.join(", ")}.`);
  return Object.freeze({
    clinicScoped: false,
    feminine: false,
    uniqueScope: [],
    selectFilters: [],
    dependents: [],
    audit: null,
    defaultSort: config.fields[0].field,
    ...config,
    fields: Object.freeze(config.fields.map((field) => Object.freeze({ type: "text", editable: true, ...field }))),
  });
};

/** Textos con género: "Especie creada.", "Ya existe una especie…". */
export const masterMessages = (config) => {
  const ending = config.feminine ? "a" : "o";
  const article = config.feminine ? "una" : "un";
  const label = capitalize(config.label);
  return {
    created: `${label} cread${ending}.`,
    updated: `${label} actualizad${ending}.`,
    activated: `${label} activad${ending}.`,
    deactivated: `${label} desactivad${ending}.`,
    deleted: `${label} eliminad${ending}.`,
    sameStatus: `${capitalize(config.feminine ? "la" : "el")} ${config.label} ya tenía ese estado.`,
    notFound: `No se encontró ${config.feminine ? "la" : "el"} ${config.label}.`,
    duplicate: `Ya existe ${article} ${config.label} con ese nombre.`,
    inUse: (count, label) => `No se puede eliminar ${config.feminine ? "la" : "el"} ${config.label}: tiene ${count} ${label}.`,
  };
};

const col = (config, suffix) => `${config.prefix}_${suffix}`;

/** Valor de la BD para la API: los importes (Decimal) como texto con dos decimales (DEC-024). */
const outValue = (field, value) => (field.type === "money" ? optionalMoneyText(value) : (value ?? null));

export const createMasterService = (config) => {
  const messages = masterMessages(config);
  const referenceFields = config.fields.filter((field) => field.type === "reference");
  const uniqueField = config.fields.find((field) => field.unique);
  const auditedColumns = [...config.fields.map((field) => field.column), "sta_id"];

  const scopeWhere = (ctx) => (config.clinicScoped ? { cli_id: ctx.cliId } : {});

  const select = Object.freeze({
    [config.idColumn]: true,
    ...Object.fromEntries(config.fields.map((field) => [field.column, true])),
    ...Object.fromEntries(referenceFields.filter((f) => f.reference.relation).map((f) => [f.reference.relation, { select: { [f.reference.labelColumn]: true } }])),
    sta_id: true,
    [col(config, "update_at")]: true,
    updated_by_user: USER_NAME_SELECT,
  });

  const toDto = (row) => {
    const dto = { [config.idField]: row[config.idColumn] };
    for (const field of config.fields) {
      dto[field.field] = outValue(field, row[field.column]);
      if (field.type === "reference" && field.reference.relation) {
        dto[`${field.field}Name`] = row[field.reference.relation]?.[field.reference.labelColumn] ?? null;
      }
    }
    return {
      ...dto,
      staId: row.sta_id,
      statusName: STATUS_NAMES[row.sta_id],
      updatedAt: row[col(config, "update_at")],
      updatedByName: userFullName(row.updated_by_user),
    };
  };

  const sortFields = Object.freeze({
    ...Object.fromEntries(
      config.fields
        .filter((field) => field.sortable)
        .map((field) => [
          field.field,
          field.type === "reference" && field.reference.relation
            ? (dir) => [{ [field.reference.relation]: { [field.reference.labelColumn]: dir } }, { [config.idColumn]: "asc" }]
            : (dir) => [{ [field.column]: dir }, { [config.idColumn]: "asc" }],
        ])
    ),
    status: (dir) => [{ sta_id: dir }, { [config.idColumn]: "asc" }],
    updatedAt: (dir) => [{ [col(config, "update_at")]: dir }, { [config.idColumn]: "asc" }],
  });

  const listWhere = (filters, ctx) =>
    filtersWhere(
      { ...scopeWhere(ctx), sta_id: { not: DELETED_STATUS } },
      config.fields
        .filter((field) => field.filter)
        .map((field) => {
          if (field.type === "reference") return idFilter(field.column, filters[field.field]);
          if (field.type === "code") return filters[field.field] ? { [field.column]: filters[field.field] } : null;
          return containsFilter(field.column, filters[field.field]);
        })
    );

  const findInScope = async (client, id, ctx) => {
    const row = await client[config.model].findUnique({ where: { [config.idColumn]: id } });
    if (!row || row.sta_id === DELETED_STATUS) return null;
    if (config.clinicScoped && row.cli_id !== ctx.cliId) return null;
    return row;
  };

  /** Un catálogo referenciado se asigna si existe y está activo, o si es el que el registro ya tenía (DEC-019). */
  const assertAssignable = async (tx, field, id, currentId) => {
    if (id === null || id === undefined) return;
    const { model, idColumn, label } = field.reference;
    const row = await tx[model].findUnique({ where: { [idColumn]: id }, select: { sta_id: true } });
    if (!row || row.sta_id === DELETED_STATUS) throw httpError(400, `${label} seleccionada no existe.`);
    if (row.sta_id !== ACTIVE_STATUS && id !== currentId) throw httpError(400, `${label} seleccionada está inactiva.`);
  };

  const assertUnique = async (tx, data, ctx, exceptId) => {
    if (!uniqueField) return;
    const scope = Object.fromEntries(config.uniqueScope.map((column) => [column, data[column] ?? null]));
    const duplicate = await tx[config.model].findFirst({
      where: {
        ...scopeWhere(ctx),
        ...scope,
        [uniqueField.column]: data[uniqueField.column],
        sta_id: { not: DELETED_STATUS },
        ...(exceptId ? { [config.idColumn]: { not: exceptId } } : {}),
      },
      select: { [config.idColumn]: true },
    });
    if (duplicate) throw httpError(409, messages.duplicate);
  };

  const audit = async (tx, operation, recordId, ctx, changes) => {
    if (!config.audit || changes.length === 0) return;
    await writeAudit(tx, { entity: config.audit.entity, recordId, operation, ctx, changes });
  };

  const toData = (input, { creating }) => {
    const data = {};
    for (const field of config.fields) {
      if (!creating && field.editable === false) continue;
      const value = input[field.field];
      if (value === undefined || value === "" || value === null) data[field.column] = null;
      else data[field.column] = field.type === "money" ? optionalMoneyText(value) : value;
    }
    return data;
  };

  /** Bloqueos de una escritura: el registro (si existe) y los catálogos que asigna, en el orden de LOCK_ORDER. */
  const locksFor = (id, data) => {
    const locks = id ? { [config.lockEntity]: [id] } : {};
    for (const field of referenceFields) {
      if (data[field.column]) locks[field.reference.lockEntity] = [...(locks[field.reference.lockEntity] ?? []), data[field.column]];
    }
    return locks;
  };

  const idempotencyTarget = {
    model: config.model,
    keyField: col(config, "idempotency_key"),
    hashField: col(config, "idempotency_hash"),
    ownerField: col(config, "create_by"),
    replay: (row) => ({ message: messages.created, [config.idField]: row[config.idColumn] }),
  };

  const runLocked = (locks, fn, opts) => (Object.keys(locks).length ? withLockedTransaction(locks, fn, opts) : withTransaction(fn, opts));

  const create = (input, ctx, idempotencyKey) => {
    const data = toData(input, { creating: true });
    return runIdempotent({
      target: idempotencyTarget,
      key: idempotencyKey,
      ownerId: ctx.useId,
      payload: data,
      execute: (idempotencyData) =>
        runLocked(locksFor(null, data), async (tx) => {
          for (const field of referenceFields) await assertAssignable(tx, field, data[field.column], null);
          await assertUnique(tx, data, ctx);
          const id = newId();
          await tx[config.model].create({
            data: {
              [config.idColumn]: id,
              ...(config.clinicScoped ? { cli_id: ctx.cliId } : {}),
              ...data,
              ...idempotencyData,
              sta_id: ACTIVE_STATUS,
              [col(config, "create_by")]: ctx.useId,
              [col(config, "update_by")]: ctx.useId,
            },
          });
          await audit(tx, AUDIT_OPERATIONS.CREATE, id, ctx, diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, auditedColumns));
          return { message: messages.created, [config.idField]: id };
        }),
    });
  };

  const update = (id, input, ctx) => {
    const data = toData(input, { creating: false });
    // Se bloquea el registro y el catálogo que se le asigna; todo se lee y valida bajo bloqueo.
    return withLockedTransaction(
      locksFor(id, data),
      async (tx) => {
        const before = await findInScope(tx, id, ctx);
        if (!before) throw notFound(messages.notFound);
        for (const field of referenceFields) {
          if (field.column in data) await assertAssignable(tx, field, data[field.column], before[field.column]);
        }
        await assertUnique(tx, { ...before, ...data }, ctx, id);
        await tx[config.model].update({ where: { [config.idColumn]: id }, data: { ...data, [col(config, "update_by")]: ctx.useId } });
        await audit(tx, AUDIT_OPERATIONS.UPDATE, id, ctx, diffFields(before, data, auditedColumns));
        return { message: messages.updated };
      },
      { idempotent: true }
    );
  };

  return {
    config,
    messages,

    pagination: async ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }, ctx) => {
      const where = listWhere(filters, ctx);
      const orderBy = resolveOrderBy(sortFields, sortField, sortOrder, config.defaultSort);
      const [result, statusCounts] = await Promise.all([
        paginate(prisma[config.model], { where: staId ? { AND: [where, { sta_id: staId }] } : where, select, orderBy }, { first, rows, page, limit }),
        countByStatus(prisma[config.model], where),
      ]);
      return { ...result, results: result.results.map(toDto), statusCounts };
    },

    get: async (id, ctx) => {
      const row = await prisma[config.model].findFirst({
        where: { [config.idColumn]: id, ...scopeWhere(ctx), sta_id: { not: DELETED_STATUS } },
        select,
      });
      if (!row) throw notFound(messages.notFound);
      return toDto(row);
    },

    /** Selector (DEC-018): activos más includeId si no está eliminado; acotable por selectFilters; tope fijo. */
    select: async ({ includeId, ...filters }, ctx) => {
      const scoped = config.selectFilters
        .map((name) => config.fields.find((field) => field.field === name))
        .filter((field) => filters[field.field])
        .map((field) =>
          field.emptyMatchesAll ? { OR: [{ [field.column]: filters[field.field] }, { [field.column]: null }] } : { [field.column]: filters[field.field] }
        );
      const rows = await prisma[config.model].findMany({
        where: {
          ...scopeWhere(ctx),
          AND: [
            ...scoped,
            { OR: [{ sta_id: ACTIVE_STATUS }, ...(includeId ? [{ [config.idColumn]: includeId, sta_id: { not: DELETED_STATUS } }] : [])] },
          ],
        },
        select: { [config.idColumn]: true, [config.selectLabel]: true, sta_id: true, ...Object.fromEntries(config.fields.map((f) => [f.column, true])) },
        orderBy: { [config.selectLabel]: "asc" },
        take: MAX_ROWS,
      });
      return rows.map((row) => ({
        value: row[config.idColumn],
        label: row[config.selectLabel],
        staId: row.sta_id,
        ...Object.fromEntries(config.fields.filter((f) => f.column !== config.selectLabel).map((f) => [f.field, outValue(f, row[f.column])])),
      }));
    },

    /** Crea (id ausente) o edita. `save` no toca el estado (DEC-020). */
    save: ({ id, ...input }, ctx, idempotencyKey) => (id ? update(id, input, ctx) : create(input, ctx, idempotencyKey)),

    changeStatus: ({ id, staId }, ctx) =>
      withLockedTransaction(
        { [config.lockEntity]: [id] },
        async (tx) => {
          const before = await findInScope(tx, id, ctx);
          if (!before) throw notFound(messages.notFound);
          if (before.sta_id === staId) return { message: messages.sameStatus };
          await tx[config.model].update({ where: { [config.idColumn]: id }, data: { sta_id: staId, [col(config, "update_by")]: ctx.useId } });
          await audit(tx, AUDIT_OPERATIONS.CHANGE_STATUS, id, ctx, diffFields(before, { sta_id: staId }, auditedColumns));
          return { message: staId === ACTIVE_STATUS ? messages.activated : messages.deactivated };
        },
        { idempotent: true }
      ),

    /** Eliminación lógica con evidencia (DEC-006); en uso → 409 con cuántos y de qué (DEC-020). */
    remove: ({ id }, ctx) =>
      withLockedTransaction({ [config.lockEntity]: [id] }, async (tx) => {
        const before = await findInScope(tx, id, ctx);
        if (!before) throw notFound(messages.notFound);
        for (const dependent of config.dependents) {
          const count = await tx[dependent.model].count({
            where: { [dependent.column]: id, ...(dependent.countDeleted ? {} : { sta_id: { not: DELETED_STATUS } }) },
          });
          if (count > 0) throw httpError(409, messages.inUse(count, dependent.label));
        }
        await tx[config.model].update({
          where: { [config.idColumn]: id },
          data: { sta_id: DELETED_STATUS, [col(config, "delete_by")]: ctx.useId, [col(config, "delete_at")]: new Date(), [col(config, "update_by")]: ctx.useId },
        });
        await audit(tx, AUDIT_OPERATIONS.DELETE, id, ctx, diffFields(before, { sta_id: DELETED_STATUS }, auditedColumns));
        return { message: messages.deleted };
      }),
  };
};
