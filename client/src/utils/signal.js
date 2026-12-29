// Semáforo de las tarjetas del teléfono (DEC-053): verde, sin nada pendiente; amarillo, falta algo; rojo,
// vencido, anulado o con deuda. En verde solo se ve la franja; en amarillo y rojo, también la etiqueta.
import { STATUS, STATUS_LABELS } from './constants';

export const green = (label) => ({ color: 'success', label, show: false });
export const yellow = (label) => ({ color: 'warning', label, show: true });
export const red = (label) => ({ color: 'error', label, show: true });
/** La etiqueta ya dice todo el estado: el chip del estado no se repite en "Ver detalle". */
export const complete = (light) => ({ ...light, complete: true });
/** Solo la franja, cuando la tarjeta ya dice el motivo de otra forma. */
export const quiet = (light) => ({ ...light, show: false });

/** Registro activo o inactivo. */
export const statusSignal = (row) =>
  row.staId === STATUS.ACTIVE ? green(STATUS_LABELS[STATUS.ACTIVE]) : yellow(STATUS_LABELS[row.staId] ?? 'Inactivo');

/** Documentos que pasan por borrador → en firme → anulado: ventas, compras, cobro. */
export const documentSignal = (row) => {
  if (row.state === 'DRAFT') return complete(yellow(row.stateName));
  if (row.state === 'CANCELLED') return complete(red(row.stateName));
  return green(row.stateName);
};
