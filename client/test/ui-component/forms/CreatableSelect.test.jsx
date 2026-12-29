import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderInForm } from '../../helpers/render';

const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const toast = vi.hoisted(() => ({ apiErrorMessage: (_err, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => toast);

const { default: CreatableSelect } = await import('ui-component/forms/CreatableSelect');

const api = {
  save: vi.fn().mockResolvedValue({ data: { breId: 'b-9', message: 'Raza creada.' } }),
  select: vi.fn().mockResolvedValue({ data: [{ value: 'b-9', label: 'Siamés' }] })
};
const CATALOG = {
  api,
  idField: 'breId',
  label: 'raza',
  feminine: true,
  permissions: 'admin.breeds',
  formFields: [{ name: 'name', label: 'Nombre', required: true }]
};

function Harness() {
  const [options, setOptions] = useState([]);
  return (
    <CreatableSelect
      catalog={CATALOG}
      name="breId"
      label="Raza"
      options={options}
      onCreated={(option) => setOptions((current) => [...current, option])}
    />
  );
}

describe('CreatableSelect (DEC-052)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('crea con lo escrito en el buscador y deja elegido lo creado', async () => {
    permissions.allowed = new Set(['admin.breeds.create']);
    const { form } = renderInForm(<Harness />, { defaultValues: { breId: null } });
    await userEvent.type(screen.getByRole('combobox', { name: 'Raza' }), 'Siamés');
    await userEvent.click(screen.getByRole('button', { name: 'Nueva raza' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nueva raza' });
    expect(within(dialog).getByRole('textbox', { name: /Nombre/ })).toHaveValue('Siamés');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(form.values().breId).toBe('b-9'));
    expect(api.save).toHaveBeenCalledWith({ breId: null, name: 'Siamés' }, expect.any(String));
    expect(api.select).toHaveBeenCalledWith({ includeId: 'b-9' });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Raza' })).toHaveValue('Siamés'));
  });

  it('sin permiso de crear no muestra el "+"', () => {
    permissions.allowed = new Set();
    renderInForm(<Harness />, { defaultValues: { breId: null } });
    expect(screen.getByRole('combobox', { name: 'Raza' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva raza' })).not.toBeInTheDocument();
  });
});
