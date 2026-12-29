// Opciones de los filtros desplegables según los datos (DEC-050). Cada desplegable lista solo los
// valores que existen entre los registros que dejan pasar los DEMÁS filtros, con su conteo: así el
// tipo limita las categorías y la categoría limita los tipos. El valor elegido se conserva aunque
// quede sin registros, para que el desplegable lo siga mostrando.

/** Conteo de registros por valor de una columna: Map valor → cantidad (sin nulos). */
export const countBy = async (model, where, column) => {
  const groups = await model.groupBy({ by: [column], where, _count: { _all: true } });
  return new Map(groups.filter((g) => g[column] !== null).map((g) => [g[column], g._count._all]));
};

/** Los filtros sin las claves indicadas (el desplegable que se calcula y los que dependen de él). */
export const withoutFilters = (filters, keys) => Object.fromEntries(Object.entries(filters).filter(([key]) => !keys.includes(key)));

const isSet = (value) => value !== undefined && value !== null && value !== "";

/**
 * Opciones de un desplegable: [{ value, label, count }] ordenadas por nombre.
 * @param {Map} counts      valor → cantidad de registros.
 * @param {Function} labelOf valor → nombre visible.
 * @param {*} selected      valor elegido hoy en ese filtro (se conserva con 0).
 */
export const facetOptions = (counts, labelOf, selected) => {
  const entries = new Map(counts);
  if (isSet(selected) && !entries.has(selected)) entries.set(selected, 0);
  return [...entries]
    .map(([value, count]) => ({ value, label: labelOf(value) ?? String(value), count }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
};
