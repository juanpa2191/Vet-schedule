import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NumberField from 'ui-component/forms/NumberField';
import { renderInForm } from '../../helpers/render';

describe('NumberField', () => {
  it('guarda un entero (Number) e ignora lo que no es dígito', async () => {
    const { form } = renderInForm(<NumberField name="qty" label="Cantidad" min={0} />, { defaultValues: { qty: null } });
    await userEvent.type(screen.getByLabelText('Cantidad'), '1a2,5');
    expect(form.values().qty).toBe(125);
    await userEvent.clear(screen.getByLabelText('Cantidad'));
    expect(form.values().qty).toBeNull();
  });

  it('valida el máximo', async () => {
    const { form } = renderInForm(<NumberField name="qty" label="Cantidad" min={0} max={10} />, { defaultValues: { qty: 50 } });
    await act(() => form.submit());
    expect(await screen.findByText('El máximo es 10.')).toBeInTheDocument();
  });
});
