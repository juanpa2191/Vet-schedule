// Cambios de la bitácora en palabras (ADR-0009, cambio "historial legible" del 2026-12-24). La bitácora
// guarda ids y fechas técnicas como evidencia y no se toca; al leerla para una pantalla, esta función
// pone junto a cada valor el texto que lee una persona: el nombre de la mascota, del veterinario, de
// la vacuna, el lote o la consulta (resueltos ahora, dentro de la clínica de la sesión), y el tipo de
// las fechas para que el cliente las formatee. Una referencia que ya no existe o es de otra clínica se
// muestra como "(no disponible)", nunca el id.
import { prisma } from "../configs/prismaClient.js";
import { toDateOnly } from "../utils/date.utils.js";
import { USER_NAME_SELECT, userFullName } from "../utils/user.utils.js";

export const UNAVAILABLE_TEXT = "(no disponible)";

/** Tipo de valor de cada campo conocido. Los que no están aquí se muestran tal cual (`text`). */
export const AUDIT_FIELD_KINDS = Object.freeze({
  pet_id: "reference",
  use_id_vet: "reference",
  vcn_id: "reference",
  plt_id: "reference",
  clr_id_consultation: "reference",
  clr_attended_at: "datetime",
  vac_next_dose_date: "date",
  vac_lot_expiry: "date",
  con_next_control_date: "date",
  dwm_next_date: "date",
});

const isEmpty = (value) => value === null || value === undefined || value === "";

const dateText = (value) => {
  if (isEmpty(value)) return null;
  const date = value instanceof Date ? toDateOnly(value) : String(value).slice(0, 10);
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};

/** Cómo se busca cada tipo de referencia: una consulta por tipo para todo el historial. */
const RESOLVERS = Object.freeze({
  pet_id: async (ids, ctx, db) => {
    const rows = await db.tbl_pets.findMany({ where: { cli_id: ctx.cliId, pet_id: { in: ids } }, select: { pet_id: true, pet_name: true, pet_record_number: true } });
    return new Map(rows.map((row) => [row.pet_id, row.pet_record_number ? `${row.pet_name} (HC ${row.pet_record_number})` : row.pet_name]));
  },
  use_id_vet: async (ids, ctx, db) => {
    const rows = await db.tbl_users.findMany({ where: { cli_id: ctx.cliId, use_id: { in: ids } }, select: { use_id: true, ...USER_NAME_SELECT.select } });
    return new Map(rows.map((row) => [row.use_id, userFullName(row)]));
  },
  vcn_id: async (ids, ctx, db) => {
    const rows = await db.tbl_vaccines.findMany({ where: { cli_id: ctx.cliId, vcn_id: { in: ids } }, select: { vcn_id: true, vcn_name: true } });
    return new Map(rows.map((row) => [row.vcn_id, row.vcn_name]));
  },
  plt_id: async (ids, ctx, db) => {
    const rows = await db.tbl_product_lots.findMany({
      where: { plt_id: { in: ids }, tbl_products: { cli_id: ctx.cliId } },
      select: { plt_id: true, plt_number: true, plt_expiry_date: true, tbl_products: { select: { prd_name: true } } },
    });
    return new Map(
      rows.map((row) => {
        const expiry = row.plt_expiry_date ? `, vence ${dateText(row.plt_expiry_date)}` : "";
        const lot = row.plt_number ? `lote ${row.plt_number}${expiry}` : "sin lote";
        return [row.plt_id, `${row.tbl_products?.prd_name ?? "Producto"} (${lot})`];
      })
    );
  },
  clr_id_consultation: async (ids, ctx, db) => {
    const rows = await db.tbl_clinical_records.findMany({ where: { cli_id: ctx.cliId, clr_id: { in: ids } }, select: { clr_id: true, clr_attended_at: true } });
    return new Map(rows.map((row) => [row.clr_id, `Consulta del ${dateText(row.clr_attended_at) ?? "—"}`]));
  },
});

/**
 * Devuelve los cambios con `oldText`, `newText` y `kind`. `oldText`/`newText` son el texto para leer
 * de una referencia (o null si el valor está vacío o no es referencia); para las fechas quedan null y
 * `kind` dice si es `date` o `datetime`. `db` puede ser la transacción en curso.
 */
export const describeChanges = async (changes, ctx, db = prisma) => {
  const idsByField = new Map();
  for (const change of changes) {
    if (AUDIT_FIELD_KINDS[change.field] !== "reference") continue;
    for (const value of [change.oldValue, change.newValue]) {
      if (isEmpty(value)) continue;
      if (!idsByField.has(change.field)) idsByField.set(change.field, new Set());
      idsByField.get(change.field).add(String(value));
    }
  }
  const names = new Map();
  await Promise.all(
    [...idsByField.entries()].map(async ([field, ids]) => {
      names.set(field, await RESOLVERS[field]([...ids], ctx, db));
    })
  );
  const textOf = (field, value) => {
    if (isEmpty(value)) return null;
    return names.get(field)?.get(String(value)) ?? UNAVAILABLE_TEXT;
  };
  return changes.map((change) => {
    const kind = AUDIT_FIELD_KINDS[change.field] ?? "text";
    if (kind !== "reference") return { ...change, kind, oldText: null, newText: null };
    return { ...change, kind, oldText: textOf(change.field, change.oldValue), newText: textOf(change.field, change.newValue) };
  });
};
