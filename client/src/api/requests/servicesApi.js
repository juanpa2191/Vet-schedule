// /api/admin/services (ADR-0017): servicios cobrables de la clínica de la sesión.
import { createMasterApi } from 'api/services/masterApi';

export const servicesApi = createMasterApi('/admin/services', { entity: 'service', plural: 'services', idField: 'svcId' });
