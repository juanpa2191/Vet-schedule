import { describe, expect, it } from 'vitest';
import { dewormingToForm, EMPTY_DEWORMING, formToDeworming, latestByKind } from 'views/clinical/dewormings/dewormingTerms';

describe('dewormingTerms (ADR-0021)', () => {
  it('al guardar, el producto va del inventario o escrito, nunca los dos', () => {
    const base = { ...EMPTY_DEWORMING, lotId: 'l-1', quantity: '1.00', productOther: 'Drontal', dose: '  ', observations: ' ok ' };
    expect(formToDeworming(base)).toMatchObject({ lotId: 'l-1', quantity: '1.00', productOther: null, dose: null, observations: 'ok' });
    expect(formToDeworming({ ...base, productMode: 'other' })).toMatchObject({ lotId: null, quantity: null, productOther: 'Drontal' });
  });

  it('del detalle al formulario elige el modo del producto', () => {
    expect(dewormingToForm({ type: 'BOTH', lotId: 'l-1', quantity: '0.50' })).toMatchObject({ type: 'BOTH', productMode: 'inventory', quantity: '0.50' });
    expect(dewormingToForm({ type: 'EXTERNAL', productOther: 'Bravecto' })).toMatchObject({ productMode: 'other', productOther: 'Bravecto', lotId: null });
  });

  it('la última de cada clase: la de ambos tipos cuenta para las dos', () => {
    const rows = [
      { clrId: 'c', type: 'EXTERNAL' },
      { clrId: 'b', type: 'BOTH' },
      { clrId: 'a', type: 'INTERNAL' }
    ];
    expect(latestByKind(rows)).toEqual({ INTERNAL: rows[1], EXTERNAL: rows[0] });
    expect(latestByKind([])).toEqual({ INTERNAL: null, EXTERNAL: null });
  });
});
