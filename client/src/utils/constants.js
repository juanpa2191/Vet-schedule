// Estados de visibilidad (DEC-025): se nombran con STATUS, nunca con el número. Deben coincidir con
// server/src/common/constants/status.constants.js.
export const STATUS = Object.freeze({ ACTIVE: 1, INACTIVE: 2, DELETED: 3 });

export const STATUS_LABELS = Object.freeze({ [STATUS.ACTIVE]: 'Activo', [STATUS.INACTIVE]: 'Inactivo', [STATUS.DELETED]: 'Eliminado' });

export const ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100];
