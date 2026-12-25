// Textos de la desparasitación (ADR-0021). Las reglas (medicamento del inventario, lote vencido,
// existencias, próxima fecha) las valida el servidor.
export const TYPE_OPTIONS = [
  { value: 'INTERNAL', label: 'Interna' },
  { value: 'EXTERNAL', label: 'Externa' },
  { value: 'BOTH', label: 'Las dos' }
];

export const TYPE_LABELS = { INTERNAL: 'Interna', EXTERNAL: 'Externa', BOTH: 'Interna y externa' };

export const ROUTE_OPTIONS = [
  { value: 'ORAL', label: 'Oral' },
  { value: 'TOPICAL', label: 'Tópica' },
  { value: 'INJECTABLE', label: 'Inyectable' },
  { value: 'OTHER', label: 'Otra' }
];

export const ROUTE_LABELS = Object.fromEntries(ROUTE_OPTIONS.map((option) => [option.value, option.label]));

export const PRODUCT_MODES = [
  { value: 'inventory', label: 'Del inventario' },
  { value: 'other', label: 'Otro (escribir)' }
];

export const DEWORMING_FIELD_LABELS = {
  dwm_type: 'Tipo de desparasitación',
  dwm_quantity: 'Cantidad usada',
  dwm_product_other: 'Producto (escrito)',
  dwm_dose: 'Dosis',
  dwm_route: 'Vía',
  dwm_weight_kg: 'Peso (kg)',
  dwm_next_date: 'Próxima desparasitación',
  dwm_observations: 'Observaciones'
};

export const EMPTY_DEWORMING = {
  type: 'INTERNAL',
  productMode: 'inventory',
  lotId: null,
  quantity: '',
  productOther: '',
  dose: '',
  route: 'ORAL',
  weightKg: '',
  nextDate: null,
  observations: ''
};

/** Del detalle del servidor al formulario. */
export const dewormingToForm = (deworming) => ({
  ...EMPTY_DEWORMING,
  type: deworming.type ?? 'INTERNAL',
  productMode: deworming.lotId ? 'inventory' : 'other',
  lotId: deworming.lotId ?? null,
  quantity: deworming.quantity ?? '',
  productOther: deworming.productOther ?? '',
  dose: deworming.dose ?? '',
  route: deworming.route ?? null,
  weightKg: deworming.weightKg ?? '',
  nextDate: deworming.nextDate ?? null,
  observations: deworming.observations ?? ''
});

const blank = (value) => (value === undefined || value === null || String(value).trim() === '' ? null : value);

/** Del formulario a la API: el producto del inventario (lote y cantidad) o el escrito, nunca los dos. */
export const formToDeworming = ({ productMode, lotId, quantity, productOther, dose, route, weightKg, nextDate, observations, type }) => ({
  type,
  lotId: productMode === 'inventory' ? (lotId ?? null) : null,
  quantity: productMode === 'inventory' ? blank(quantity) : null,
  productOther: productMode === 'other' ? productOther.trim() : null,
  dose: blank(dose) && dose.trim(),
  route: blank(route),
  weightKg: blank(weightKg),
  nextDate: nextDate ?? null,
  observations: blank(observations) && observations.trim()
});

/**
 * La última desparasitación cerrada de cada clase (interna y externa) de la lista del servidor, que viene
 * de la más reciente a la más vieja. La de ambos tipos cuenta para las dos.
 */
export const latestByKind = (rows) => {
  const covers = (row, kind) => row.type === kind || row.type === 'BOTH';
  return {
    INTERNAL: rows.find((row) => covers(row, 'INTERNAL')) ?? null,
    EXTERNAL: rows.find((row) => covers(row, 'EXTERNAL')) ?? null
  };
};
