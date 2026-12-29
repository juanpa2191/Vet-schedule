import { describe, expect, it } from 'vitest';
import { STATUS } from 'utils/constants';
import { documentSignal, quiet, statusSignal } from 'utils/signal';

describe('semáforo de las tarjetas (DEC-053)', () => {
  it('activo en verde sin etiqueta a la vista; inactivo en amarillo con etiqueta', () => {
    expect(statusSignal({ staId: STATUS.ACTIVE })).toMatchObject({ color: 'success', show: false });
    expect(statusSignal({ staId: STATUS.INACTIVE })).toMatchObject({ color: 'warning', show: true });
  });

  it('documentos: borrador amarillo, anulado rojo, en firme verde', () => {
    expect(documentSignal({ state: 'DRAFT', stateName: 'Borrador' })).toMatchObject({ color: 'warning', complete: true });
    expect(documentSignal({ state: 'CANCELLED', stateName: 'Anulada' })).toMatchObject({ color: 'error', complete: true });
    expect(documentSignal({ state: 'SENT', stateName: 'Enviada' })).toMatchObject({ color: 'success', show: false });
  });

  it('quiet conserva el color y oculta la etiqueta', () => {
    expect(quiet(statusSignal({ staId: STATUS.INACTIVE }))).toMatchObject({ color: 'warning', show: false });
  });
});
