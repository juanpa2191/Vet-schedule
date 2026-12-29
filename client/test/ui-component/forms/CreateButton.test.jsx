import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IntervalField from 'ui-component/forms/IntervalField';
import WithCreateButton from 'ui-component/forms/WithCreateButton';
import { renderInForm, renderWithProviders } from '../../helpers/render';

describe('WithCreateButton (DEC-052)', () => {
  it('pone el "+" con su nombre accesible, y sin permiso solo queda el campo', async () => {
    const onCreate = vi.fn();
    const { rerender } = renderWithProviders(
      <WithCreateButton label="Nueva marca" onCreate={onCreate}>
        <input aria-label="Marca" />
      </WithCreateButton>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Nueva marca' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    rerender(
      <WithCreateButton label="Nueva marca" onCreate={onCreate} hidden>
        <input aria-label="Marca" />
      </WithCreateButton>
    );
    expect(screen.queryByRole('button', { name: 'Nueva marca' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Marca')).toBeInTheDocument();
  });
});

describe('IntervalField', () => {
  it('un plazo que no es de los comunes se escribe en meses', async () => {
    const { form } = renderInForm(<IntervalField name="every" label="Se repite" />, { defaultValues: { every: '9' } });
    const months = screen.getByLabelText(/^Cada/);
    expect(months).toHaveValue('9');
    await userEvent.clear(months);
    await userEvent.type(months, '18');
    expect(form.values().every).toBe('18');
  });
});
