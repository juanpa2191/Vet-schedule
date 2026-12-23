// /api/admin/municipalities (ADR-0017): municipios DANE, catálogo global que mantiene la plataforma.
import { createMasterApi } from 'api/services/masterApi';

export const municipalitiesApi = createMasterApi('/admin/municipalities', { entity: 'municipality', plural: 'municipalities', idField: 'munId' });

/** Opciones del selector de municipio (listado activo por nombre; el selector estándar tiene tope fijo). */
export const searchMunicipalitiesAPI = (search) =>
  municipalitiesApi
    .pagination({ name: search?.trim() || undefined, staId: 1, rows: 30, sortField: 'name', sortOrder: 1 })
    .then(({ data }) => data.results.map((row) => ({ value: row.munId, label: `${row.name} (${row.department})` })));
