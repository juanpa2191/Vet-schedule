// Textos del inventario (ADR-0016). Las reglas (stock que no queda negativo, lotes vencidos, vacuna ligada)
// las valida el servidor; aquí solo los nombres en pantalla.
export const PRODUCT_TYPE_OPTIONS = [
  { value: 'MEDICATION', label: 'Medicamento' },
  { value: 'VACCINE', label: 'Vacuna' },
  { value: 'MEDICAL_SUPPLY', label: 'Insumo médico' },
  { value: 'RETAIL', label: 'Producto de venta' }
];

export const UNIT_OPTIONS = [
  { value: 'UNIT', label: 'Unidad' },
  { value: 'TABLET', label: 'Tableta' },
  { value: 'CAPSULE', label: 'Cápsula' },
  { value: 'ML', label: 'ml' },
  { value: 'BOTTLE', label: 'Frasco' },
  { value: 'AMPOULE', label: 'Ampolla' },
  { value: 'DOSE', label: 'Dosis' },
  { value: 'SACHET', label: 'Sobre' },
  { value: 'BOX', label: 'Caja' },
  { value: 'G', label: 'g' },
  { value: 'KG', label: 'kg' }
];

export const ALERT_OPTIONS = [
  { value: 'LOW', label: 'Stock bajo' },
  { value: 'EXPIRING', label: 'Por vencer' },
  { value: 'EXPIRED', label: 'Vencidos' }
];

export const MOVEMENT_TYPE_LABELS = {
  ENTRY: 'Entrada de compra',
  ENTRY_VOID: 'Entrada anulada',
  VACCINATION: 'Vacuna aplicada',
  VACCINATION_VOID: 'Vacuna devuelta',
  DEWORMING: 'Desparasitación aplicada',
  DEWORMING_VOID: 'Desparasitación devuelta',
  PATIENT_USE: 'Uso en paciente',
  INTERNAL_USE: 'Consumo interno',
  DISPENSE: 'Entrega al propietario',
  ADJUST_IN: 'Ajuste de entrada',
  ADJUST_OUT: 'Ajuste de salida',
  WRITE_OFF: 'Baja',
  SALE: 'Venta',
  SALE_RETURN: 'Devolución de venta'
};

export const MOVEMENT_TYPE_OPTIONS = Object.entries(MOVEMENT_TYPE_LABELS).map(([value, label]) => ({ value, label }));

export const EXIT_TYPE_OPTIONS = ['PATIENT_USE', 'INTERNAL_USE', 'DISPENSE'].map((value) => ({
  value,
  label: MOVEMENT_TYPE_LABELS[value]
}));
export const ADJUSTMENT_TYPE_OPTIONS = [
  { value: 'ADJUST_IN', label: 'Ajuste de entrada (sobra en el conteo)' },
  { value: 'ADJUST_OUT', label: 'Ajuste de salida (falta en el conteo)' },
  { value: 'WRITE_OFF', label: 'Baja por vencimiento, daño o pérdida' }
];

const labelOf = (options) => (value) => options.find((option) => option.value === value)?.label ?? value ?? '';
export const productTypeLabel = labelOf(PRODUCT_TYPE_OPTIONS);
export const unitLabel = labelOf(UNIT_OPTIONS);

/** Las cantidades llegan como texto con dos decimales ("2.50"): se muestran sin ceros de sobra ("2,5"). */
export const fQuantity = (text) => {
  if (text === null || text === undefined || text === '') return '';
  const [whole, decimals = ''] = String(text).split('.');
  let end = decimals.length;
  while (end > 0 && decimals[end - 1] === '0') end -= 1;
  const trimmed = decimals.slice(0, end);
  return trimmed ? `${whole},${trimmed}` : whole;
};

/** Texto de cantidad para la API desde lo escrito ("2,5" → "2.5"). */
export const quantityText = (value) =>
  String(value ?? '')
    .trim()
    .replace(',', '.');

export const QUANTITY_PATTERN = /^\d{1,10}([.,]\d{1,2})?$/;

export const quantityRules = (label = 'la cantidad') => ({
  required: `Falta ${label}.`,
  validate: (value) => {
    const text = String(value ?? '').trim();
    return (QUANTITY_PATTERN.test(text) && /[1-9]/.test(text)) || 'Escribe una cantidad mayor que cero, con máximo dos decimales.';
  }
});

/** ¿Una cantidad en texto ("0.00", "2.50", "-1.00") es mayor que cero? Sin pasar por Number (DEC-024). */
export const isPositiveQuantity = (text) => !String(text ?? '').startsWith('-') && /[1-9]/.test(String(text ?? ''));

export const ENTRY_STATE_OPTIONS = [
  { value: 'ACTIVE', label: 'Vigente' },
  { value: 'VOIDED', label: 'Anulada' }
];
export const entryStateLabel = labelOf(ENTRY_STATE_OPTIONS);

/** Motivo de una anulación o de un ajuste: mismos límites que el servidor. */
export const REASON_MIN = 3;
export const REASON_MAX = 300;
export const reasonRules = (label = 'el motivo') => ({
  required: `Falta ${label}.`,
  minLength: { value: REASON_MIN, message: `Mínimo ${REASON_MIN} caracteres.` },
  maxLength: { value: REASON_MAX, message: `Máximo ${REASON_MAX} caracteres.` }
});

/** Nombre de un lote en pantalla: el lote por defecto de un producto sin lotes se ve como "Sin lote". */
export const lotName = (lot) => (lot.isDefault ? 'Sin lote' : `Lote ${lot.number}`);

// Carga desde Excel (fase 11, bloque C).

/** "Fila 14, Vencimiento: la fecha ya pasó." */
export const importErrorText = (error) => {
  const where = error.column ? `Fila ${error.row}, ${error.column}` : `Fila ${error.row}`;
  return `${where}: ${error.message}`;
};

/** Encabezado de los errores del archivo: cuántos son y que con uno solo no se guarda nada. */
export const errorsHeadline = (total, shown) => {
  let count = `${total} errores`;
  if (total === 1) count = 'un error';
  const partial = total > shown ? `; aquí están los primeros ${shown}` : '';
  return `El archivo tiene ${count}${partial}. Corrígelos en Excel y vuelve a subirlo: con un error no se guarda nada.`;
};
