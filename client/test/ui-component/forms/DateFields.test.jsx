import { describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import DateField from 'ui-component/forms/DateField';
import DateRangeField from 'ui-component/forms/DateRangeField';
import { renderInForm, renderWithProviders } from '../../helpers/render';

// El campo de fecha de MUI X divide el texto en secciones (dd/mm/aaaa): lo que se prueba aquí es el
// contrato con el formulario; la conversión está en test/utils/dateValue.test.js.
const fieldText = (label) => screen.getByRole('group', { name: label }).textContent;

describe('DateField', () => {
  it('muestra el valor "AAAA-MM-DD" del formulario sin desfase de zona', () => {
    renderInForm(<DateField name="due" label="Vencimiento" />, { defaultValues: { due: '2026-09-30' } });
    expect(fieldText('Vencimiento')).toContain('30');
    expect(fieldText('Vencimiento')).toContain('09');
    expect(fieldText('Vencimiento')).toContain('2026');
  });

  it('obligatorio y vacío → mensaje de la regla', async () => {
    const { form } = renderInForm(<DateField name="due" label="Vencimiento" rules={{ required: 'La fecha es obligatoria.' }} />, {
      defaultValues: { due: null }
    });
    await act(() => form.submit());
    expect(await screen.findByText('La fecha es obligatoria.')).toBeInTheDocument();
  });
});

describe('DateRangeField', () => {
  it('muestra los dos extremos del rango', () => {
    renderWithProviders(<DateRangeField value={{ from: '2026-01-01', to: '2026-01-31' }} onChange={vi.fn()} />);
    expect(fieldText('Desde')).toContain('2026');
    expect(fieldText('Hasta')).toContain('31');
  });
});
