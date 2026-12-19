// Listados paginados (DEC-013) y filtros por campo (DEC-022).
import { isId } from "./id.utils.js";

// Todo listado pasa por `paginate`: tope de MAX_ROWS, respuesta { results, total, page, limit, totalPages }.

export const MAX_ROWS = 100;
const DEFAULT_ROWS = 10;

const clampLimit = (value) => Math.min(Math.max(Number.parseInt(value, 10) || DEFAULT_ROWS, 1), MAX_ROWS);

/** Acepta { first, rows } (tablas con paginador) o { page, limit } (página desde 1). */
export const resolvePagination = ({ first, rows, page, limit } = {}) => {
  if (rows !== undefined || first !== undefined) {
    const size = clampLimit(rows);
    const offset = Math.max(Number.parseInt(first, 10) || 0, 0);
    return { skip: offset, take: size, page: Math.floor(offset / size) + 1 };
  }
  const size = clampLimit(limit);
  const current = Math.max(Number.parseInt(page, 10) || 1, 1);
  return { skip: (current - 1) * size, take: size, page: current };
};

/** Lista paginada. `model` es prisma.tbl_x (o tx.tbl_x dentro de una transacción). */
export const paginate = async (model, { where, select, include, orderBy }, pagination) => {
  const { skip, take, page } = resolvePagination(pagination);
  const [results, total] = await Promise.all([
    model.findMany({ where, select, include, orderBy, skip, take }),
    model.count({ where }),
  ]);
  return { results, total, page, limit: take, totalPages: Math.ceil(total / take) };
};

// — Filtros (DEC-022): cada helper devuelve una condición o null; filtersWhere las une en un AND. —

export const containsFilter = (field, value) => {
  const text = typeof value === "string" ? value.trim() : "";
  return text ? { [field]: { contains: text } } : null;
};

/** Filtro por id: UUID para tablas de datos (ADR-0014), entero positivo para catálogos fijos. */
export const idFilter = (field, value) => {
  if (isId(value)) return { [field]: value };
  if (typeof value === "string" && value.includes("-")) return null;
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? { [field]: id } : null;
};

/** Rango de fechas inclusivo en los dos extremos (AAAA-MM-DD, en UTC). */
export const dateRangeFilter = (field, from, to) => {
  const range = {};
  if (from) range.gte = new Date(`${from}T00:00:00.000Z`);
  if (to) range.lte = new Date(`${to}T23:59:59.999Z`);
  return Object.keys(range).length ? { [field]: range } : null;
};

/** Une las condiciones fijas (alcance, no eliminados) y los filtros en un AND: un filtro nunca pisa otra condición. */
export const filtersWhere = (base, filters) => {
  const conditions = filters.filter(Boolean);
  return conditions.length ? { AND: [base, ...conditions] } : base;
};

/** Orden desde una lista blanca: { campoCliente: (dir) => orderBy }. Nunca el sortField crudo. */
export const resolveOrderBy = (sortFields, sortField, sortOrder, fallback) =>
  (sortFields[sortField] ?? sortFields[fallback])(Number(sortOrder) === -1 ? "desc" : "asc");

/** Conteo por estado para las pestañas (dentro de los mismos filtros, sin el filtro de estado). */
export const countByStatus = async (model, where) => {
  const groups = await model.groupBy({ by: ["sta_id"], where, _count: { _all: true } });
  return Object.fromEntries(groups.map((group) => [group.sta_id, group._count._all]));
};
