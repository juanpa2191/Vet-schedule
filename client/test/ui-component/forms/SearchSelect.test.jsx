import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { renderInForm } from '../../helpers/render';

const OPTIONS = [
  { value: 1, label: 'Cédula de ciudadanía' },
  { value: 2, label: 'Cédula de extranjería' },
  { value: 4, label: 'Pasaporte' }
];

describe('SearchSelect', () => {
  it('filtra sin tildes ni mayúsculas y guarda el value de la opción', async () => {
    const { form } = renderInForm(<SearchSelect name="type" label="Tipo" options={OPTIONS} />, { defaultValues: { type: null } });
    await userEvent.type(screen.getByLabelText('Tipo'), 'CEDULA');
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Cédula de ciudadanía', 'Cédula de extranjería']);
    await userEvent.click(options[1]);
    expect(form.values().type).toBe(2);
  });

  it('muestra la opción del valor inicial', () => {
    renderInForm(<SearchSelect name="type" label="Tipo" options={OPTIONS} />, { defaultValues: { type: 4 } });
    expect(screen.getByLabelText('Tipo')).toHaveValue('Pasaporte');
  });

  it('con varias opciones guarda la lista de values', async () => {
    const { form } = renderInForm(<SearchSelect name="types" label="Tipos" options={OPTIONS} multiple />, { defaultValues: { types: [] } });
    await userEvent.click(screen.getByLabelText('Tipos'));
    await userEvent.click(await screen.findByRole('option', { name: 'Pasaporte' }));
    expect(form.values().types).toEqual([4]);
  });

  it('con loadOptions busca en el servidor con el texto escrito', async () => {
    const loadOptions = vi.fn().mockResolvedValue([{ value: 9, label: 'Medellín' }]);
    const { form } = renderInForm(<SearchSelect name="city" label="Ciudad" loadOptions={loadOptions} />, { defaultValues: { city: null } });
    await userEvent.type(screen.getByLabelText('Ciudad'), 'med');
    await waitFor(() => expect(loadOptions).toHaveBeenLastCalledWith('med'));
    await userEvent.click(await screen.findByRole('option', { name: 'Medellín' }));
    expect(form.values().city).toBe(9);
  });
});
