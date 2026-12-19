import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TextInput from 'ui-component/forms/TextInput';
import { renderInForm } from '../../helpers/render';

describe('TextInput', () => {
  it('guarda lo escrito y muestra el contador con maxLength', async () => {
    const { form } = renderInForm(<TextInput name="name" label="Nombre" maxLength={10} />, { defaultValues: { name: '' } });
    await userEvent.type(screen.getByLabelText('Nombre'), 'Ana');
    expect(form.values().name).toBe('Ana');
    expect(screen.getByText('3/10')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('maxlength', '10');
  });

  it('muestra el mensaje de la regla obligatoria al validar', async () => {
    const { form } = renderInForm(<TextInput name="name" label="Nombre" rules={{ required: 'El nombre es obligatorio.' }} />, {
      defaultValues: { name: '' }
    });
    await act(() => form.submit());
    expect(await screen.findByText('El nombre es obligatorio.')).toBeInTheDocument();
  });

  it('la contraseña se puede mostrar y ocultar', async () => {
    renderInForm(<TextInput name="password" label="Contraseña" type="password" />, { defaultValues: { password: 'secreto1' } });
    const input = screen.getByLabelText('Contraseña');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(input).toHaveAttribute('type', 'text');
  });
});
