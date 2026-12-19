import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const toast = vi.hoisted(() => ({ apiErrorMessage: (err, fallback) => err?.response?.data?.message ?? fallback, showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => toast);

const { default: MasterPage } = await import('ui-component/extended/MasterPage');

const ROW = { breId: 'b-1', name: 'Criollo', speId: 's-1', speIdName: 'Perro', staId: 1, updatedAt: null, updatedByName: null };
const SPECIES = [
  { value: 's-1', label: 'Perro' },
  { value: 's-2', label: 'Gato' }
];

const makeApi = () => ({
  pagination: vi.fn().mockResolvedValue({ data: { results: [ROW], total: 1, statusCounts: { 1: 1 } } }),
  get: vi.fn().mockResolvedValue({ data: ROW }),
  save: vi.fn().mockResolvedValue({ data: { message: 'Raza creada.' } }),
  changeStatus: vi.fn().mockResolvedValue({ data: { message: 'Raza desactivada.' } }),
  remove: vi.fn().mockResolvedValue({ data: { message: 'Raza eliminada.' } })
});
const loadSpecies = vi.fn().mockResolvedValue(SPECIES);
const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true },
  { field: 'speId', headerName: 'Especie', render: (row) => row.speIdName }
];
const FILTERS = [{ key: 'name', label: 'Nombre', type: 'text' }];
const FORM = [
  { name: 'speId', label: 'Especie', type: 'select', required: true, loadOptions: loadSpecies },
  { name: 'name', label: 'Nombre', required: true, maxLength: 80 }
];

let api;
const renderPage = () =>
  render(
    <AppProviders>
      <ConfirmProvider>
        <MasterPage
          title="Razas"
          idField="breId"
          api={api}
          permissions="admin.breeds"
          columns={COLUMNS}
          filterFields={FILTERS}
          formFields={FORM}
          label="raza"
          labelPlural="razas"
          feminine
        />
      </ConfirmProvider>
    </AppProviders>
  );

describe('MasterPage (DEC-021)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api = makeApi();
  });

  it('solo con permiso de ver lista sin botón de crear ni acciones', async () => {
    permissions.allowed = new Set(['admin.breeds.view']);
    renderPage();
    expect((await screen.findAllByText('Criollo')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Nueva raza' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
    expect(api.pagination.mock.calls[0][0]).toMatchObject({ first: 0, sortField: 'name', staId: null });
  });

  it('crea con las opciones del selector, la clave de idempotencia y recarga el listado', async () => {
    permissions.allowed = new Set(['admin.breeds.view', 'admin.breeds.create']);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva raza' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nueva raza' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findAllByText('Este campo es requerido.')).toHaveLength(2);
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Especie/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Gato' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Nombre/ }), 'Siamés');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    const [values, key] = api.save.mock.calls[0];
    expect(values).toEqual({ breId: null, speId: 's-2', name: 'Siamés' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(toast.showSuccess).toHaveBeenCalledWith('Raza creada.');
    await waitFor(() => expect(api.pagination).toHaveBeenCalledTimes(2));
  });

  it('edita lo que trae el servidor, sin clave, pidiendo las opciones con la elegida', async () => {
    permissions.allowed = new Set(['admin.breeds.view', 'admin.breeds.edit']);
    api.save.mockResolvedValue({ data: { message: 'Raza actualizada.' } });
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Editar' }))[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Editar raza' });
    expect(await within(dialog).findByDisplayValue('Criollo')).toBeInTheDocument();
    expect(loadSpecies).toHaveBeenCalledWith('s-1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith({ breId: 'b-1', speId: 's-1', name: 'Criollo' }, null));
  });

  it('eliminar confirma antes y muestra el mensaje del servidor si está en uso', async () => {
    permissions.allowed = new Set(['admin.breeds.view', 'admin.breeds.delete']);
    api.remove.mockRejectedValue({ response: { data: { message: 'No se puede eliminar la raza: tiene 2 mascotas.' } } });
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Eliminar' }))[0]);
    const confirm = await screen.findByRole('dialog', { name: '¿Eliminar la raza Criollo?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(toast.showError).toHaveBeenCalledWith('No se puede eliminar la raza: tiene 2 mascotas.'));
    expect(api.remove).toHaveBeenCalledWith('b-1');
  });

  it('desactivar confirma y manda el estado inactivo', async () => {
    permissions.allowed = new Set(['admin.breeds.view', 'admin.breeds.changeStatus']);
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Desactivar' }))[0]);
    const confirm = await screen.findByRole('dialog', { name: '¿Desactivar la raza Criollo?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(api.changeStatus).toHaveBeenCalledWith('b-1', 2));
  });
});
