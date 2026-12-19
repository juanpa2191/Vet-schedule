import { describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CheckboxField from 'ui-component/forms/CheckboxField';
import SwitchField from 'ui-component/forms/SwitchField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import FormSection from 'ui-component/forms/FormSection';
import { renderInForm, renderWithProviders } from '../../helpers/render';

describe('CheckboxField y SwitchField', () => {
  it('guardan booleanos', async () => {
    const { form } = renderInForm(
      <>
        <CheckboxField name="accepts" label="Acepto" />
        <SwitchField name="notify" label="Avisos" />
      </>,
      { defaultValues: { accepts: false, notify: true } }
    );
    await userEvent.click(screen.getByLabelText('Acepto'));
    await userEvent.click(screen.getByLabelText('Avisos'));
    expect(form.values()).toEqual({ accepts: true, notify: false });
  });

  it('la casilla obligatoria muestra su mensaje', async () => {
    const { form } = renderInForm(<CheckboxField name="accepts" label="Acepto" rules={{ required: 'Debes aceptar.' }} />, {
      defaultValues: { accepts: false }
    });
    await act(() => form.submit());
    expect(await screen.findByText('Debes aceptar.')).toBeInTheDocument();
  });
});

describe('RadioGroupField', () => {
  it('guarda el value con su tipo original (número)', async () => {
    const options = [
      { value: 1, label: 'Uno' },
      { value: 2, label: 'Dos' }
    ];
    const { form } = renderInForm(<RadioGroupField name="n" label="Número" options={options} />, { defaultValues: { n: 1 } });
    await userEvent.click(screen.getByLabelText('Dos'));
    expect(form.values().n).toBe(2);
  });
});

describe('FormSection', () => {
  it('muestra "Agregar" solo cuando recibe onAdd', async () => {
    const onAdd = vi.fn();
    const { rerender } = renderWithProviders(<FormSection title="Cuotas" onAdd={onAdd} addLabel="Agregar cuota" />);
    await userEvent.click(screen.getByRole('button', { name: 'Agregar cuota' }));
    expect(onAdd).toHaveBeenCalledOnce();
    rerender(<FormSection title="Cuotas" />);
    expect(screen.queryByRole('button', { name: /Agregar/ })).not.toBeInTheDocument();
  });
});
