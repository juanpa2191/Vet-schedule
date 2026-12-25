// Etiquetas y reglas de la caja y la facturación en el cliente (ADR-0017). Los importes viajan como texto
// con dos decimales (DEC-024); aquí no se calcula nada que el servidor no vuelva a validar.
import { blobErrorMessage, downloadBlob } from 'utils/download';
import { showError } from 'services/ToastService';

export const VAT_OPTIONS = [
  { value: 'IVA_19', label: 'IVA 19 %' },
  { value: 'IVA_5', label: 'IVA 5 %' },
  { value: 'EXEMPT', label: 'Exento (0 %)' },
  { value: 'EXCLUDED', label: 'Excluido (sin IVA)' }
];
export const vatLabel = (value) => VAT_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const ATTENTION_OPTIONS = [
  { value: 'CONSULTATION', label: 'Consulta' },
  { value: 'VACCINATION', label: 'Vacunación' },
  { value: 'DEWORMING', label: 'Desparasitación' }
];
export const attentionLabel = (value) => ATTENTION_OPTIONS.find((option) => option.value === value)?.label ?? null;

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'DEBIT_CARD', label: 'Tarjeta débito' },
  { value: 'CREDIT_CARD', label: 'Tarjeta crédito' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'OTHER', label: 'Otro' }
];
export const paymentMethodLabel = (value) => PAYMENT_METHOD_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const SALE_STATE_OPTIONS = [
  { value: 'OPEN', label: 'Abierta' },
  { value: 'PAID', label: 'Pagada' },
  { value: 'DISCARDED', label: 'Descartada' }
];
export const saleStateLabel = (value) => SALE_STATE_OPTIONS.find((option) => option.value === value)?.label ?? value;
export const saleStateColor = (value) => ({ OPEN: 'warning', PAID: 'success' })[value] ?? 'default';

export const DOCUMENT_STATUS = {
  PENDING: { label: 'Enviando a la DIAN', color: 'info' },
  ACCEPTED: { label: 'Aceptada por la DIAN', color: 'success' },
  REJECTED: { label: 'Rechazada por la DIAN', color: 'error' },
  SEND_ERROR: { label: 'Error de envío', color: 'warning' }
};

export const CREDIT_CONCEPT_OPTIONS = [
  { value: 'RETURN', label: 'Devolución de productos' },
  { value: 'CANCELLATION', label: 'Anulación de la venta' },
  { value: 'DISCOUNT', label: 'Descuento posterior' },
  { value: 'PRICE_ADJUSTMENT', label: 'Ajuste de precio' }
];
/** Conceptos que devuelven unidades (y pueden volver al inventario). */
export const QUANTITY_CONCEPTS = ['RETURN', 'CANCELLATION'];

export const DOC_MODE_LABELS = { INTERNAL: 'Recibo de caja interno', ELECTRONIC: 'Factura electrónica (DIAN)' };
export const PERSON_TYPE_OPTIONS = [
  { value: 'NATURAL', label: 'Persona natural' },
  { value: 'LEGAL', label: 'Persona jurídica' }
];

export const REASON_MIN = 3;
export const REASON_MAX = 300;
export const reasonRules = (label = 'el motivo') => ({
  required: `Falta ${label}.`,
  minLength: { value: REASON_MIN, message: `Mínimo ${REASON_MIN} caracteres.` },
  maxLength: { value: REASON_MAX, message: `Máximo ${REASON_MAX} caracteres.` }
});

const QUANTITY = /^\d{1,10}([.,]\d{1,2})?$/;
export const quantityRules = () => ({
  required: 'Falta la cantidad.',
  validate: (value) => (QUANTITY.test(String(value ?? '').trim()) && Number(String(value).replace(',', '.')) > 0) || 'Cantidad mayor que cero, con hasta dos decimales.'
});
export const quantityText = (value) => String(value ?? '').trim().replace(',', '.');

/** Descarga un PDF de la API (`request()` devuelve la respuesta con el Blob) y muestra el error si falla. */
export const downloadPdf = async (request, fileName, fallback = 'No se pudo descargar el PDF.') => {
  try {
    const { data } = await request();
    downloadBlob(data, fileName);
  } catch (err) {
    showError(await blobErrorMessage(err, fallback));
  }
};

// Vista previa de importes en centavos enteros (BigInt), sin punto flotante. El valor que cuenta es el
// que calcula el servidor al guardar y al cobrar.
const toHundredths = (text) => {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [int, frac = ''] = clean.split('.');
  return BigInt(int) * 100n + BigInt(`${frac}00`.slice(0, 2));
};
const hundredthsText = (value) => {
  const abs = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
};

/** Total de una línea: cantidad × precio − descuento (con IVA incluido), redondeado a centavos. */
export const linePreview = ({ quantity, unitPrice, discount }) => {
  const qty = toHundredths(quantity);
  const price = toHundredths(unitPrice);
  if (qty === null || price === null) return null;
  const gross = (qty * price + 50n) / 100n;
  return hundredthsText(gross - (toHundredths(discount) ?? 0n));
};

/** Suma de importes en texto; los inválidos no cuentan. */
export const sumPreview = (values) => hundredthsText(values.reduce((acc, value) => acc + (toHundredths(value) ?? 0n), 0n));

/** a − b en texto. */
export const differencePreview = (a, b) => hundredthsText((toHundredths(a) ?? 0n) - (toHundredths(b) ?? 0n));
