// /api/admin/species (ADR-0006): catálogo global de especies.
import { createMasterApi } from 'api/services/masterApi';

export const speciesApi = createMasterApi('/admin/species', { entity: 'species', plural: 'species', idField: 'speId' });
