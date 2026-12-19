// /api/admin/breeds (ADR-0006): razas, cada una de una especie.
import { createMasterApi } from 'api/services/masterApi';

export const breedsApi = createMasterApi('/admin/breeds', { entity: 'breed', plural: 'breeds', idField: 'breId' });
