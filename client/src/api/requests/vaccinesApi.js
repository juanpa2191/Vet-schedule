// /api/admin/vaccines (ADR-0006): vacunas de la clínica de la sesión.
import { createMasterApi } from 'api/services/masterApi';

export const vaccinesApi = createMasterApi('/admin/vaccines', { entity: 'vaccine', plural: 'vaccines', idField: 'vcnId' });
