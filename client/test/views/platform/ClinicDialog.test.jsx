import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

// Valor de prueba armado por partes: no es una credencial real.
const TEMP = ['Tmp', '9xYz', '42'].join('-');

const api = vi.hoisted(() => ({ getClinicAPI: vi.fn(), createClinicAPI: vi.fn(), updateClinicAPI: vi.fn() }));
vi.mock('api/requests/clinicsApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: ClinicDialog } = await import('views/platform/clinics/components/ClinicDialog');

const CLINIC = {
  cliId: '00000000-0000-7000-8000-0000000000c2',
  name: 'Clínica Huellitas',
  taxId: '900555666-1',
  address: 'Carrera 43A # 1-50',
  city: 'Medellín',
  phone: '6043332211',
  email: null,
  timezone: 'America/Bogota',
  staId: 1
};

const textbox = (dialog, name) => within(dialog).getByRole('textbox', { name });

const fillClinic = async (dialog) => {
  await userEvent.type(textbox(dialog, /Nombre de la clínica/), 'Clínica Huellitas');
  await userEvent.type(textbox(dialog, /^NIT/), '900555666-1');
  await userEvent.type(textbox(dialog, /^Teléfono/), '6043332211');
  await userEvent.type(textbox(dialog, /^Dirección/), 'Carrera 43A # 1-50');
  await userEvent.type(textbox(dialog, /^Ciudad/), 'Medellín');
};

const setup = () => {
  const ref = createRef();
  const onSaved = vi.fn();
  const onCreated = vi.fn();
  renderWithProviders(<ClinicDialog ref={ref} onSaved={onSaved} onCreated={onCreated} />);
  return { ref, onSaved, onCreated };
};

describe('ClinicDialog (ADR-0015)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('no guarda sin los datos requeridos de la clínica y del administrador', async () => {
    const { ref } = setup();
    act(() => ref.current.newClinic());
    const dialog = await screen.findByRole('dialog', { name: 'Nueva clínica' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByText('El nombre es requerido.')).toBeInTheDocument();
    expect(within(dialog).getByText('El NIT es requerido.')).toBeInTheDocument();
    expect(within(dialog).getByText('El nombre del administrador es requerido.')).toBeInTheDocument();
    expect(within(dialog).getByText('El apellido del administrador es requerido.')).toBeInTheDocument();
    expect(within(dialog).getByText('El correo del administrador es requerido.')).toBeInTheDocument();
    expect(api.createClinicAPI).not.toHaveBeenCalled();
  });

  it('al crear manda los datos del primer administrador con la clave de idempotencia y entrega la respuesta', async () => {
    const response = { message: 'Clínica creada.', cliId: CLINIC.cliId, adminEmail: 'ana@huellitas.co', temporaryPassword: TEMP };
    api.createClinicAPI.mockResolvedValue({ data: response });
    const { ref, onSaved, onCreated } = setup();
    act(() => ref.current.newClinic());
    const dialog = await screen.findByRole('dialog', { name: 'Nueva clínica' });
    await fillClinic(dialog);
    await userEvent.type(textbox(dialog, /^Nombre\s*\*?$/), 'Ana');
    await userEvent.type(textbox(dialog, /^Apellido/), 'Gómez');
    await userEvent.type(textbox(dialog, /^Correo\s*\*?$/), 'ana@huellitas.co');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.createClinicAPI).toHaveBeenCalled());
    const [values, key] = api.createClinicAPI.mock.calls[0];
    expect(values).toEqual({
      name: 'Clínica Huellitas',
      taxId: '900555666-1',
      address: 'Carrera 43A # 1-50',
      city: 'Medellín',
      phone: '6043332211',
      email: '',
      timezone: 'America/Bogota',
      adminName: 'Ana',
      adminLastname: 'Gómez',
      adminEmail: 'ana@huellitas.co'
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalled();
    expect(onCreated).toHaveBeenCalledWith(response);
    expect(api.updateClinicAPI).not.toHaveBeenCalled();
  });

  it('al editar no pide administrador y manda solo los datos de la clínica', async () => {
    api.getClinicAPI.mockResolvedValue({ data: CLINIC });
    api.updateClinicAPI.mockResolvedValue({ data: { message: 'Clínica actualizada.' } });
    const { ref, onSaved, onCreated } = setup();
    await act(() => ref.current.editClinic({ cliId: CLINIC.cliId }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar clínica' });
    const city = await within(dialog).findByDisplayValue('Medellín');
    expect(within(dialog).queryByText('Primer administrador')).not.toBeInTheDocument();
    await userEvent.clear(city);
    await userEvent.type(city, 'Envigado');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.updateClinicAPI).toHaveBeenCalled());
    const [values] = api.updateClinicAPI.mock.calls[0];
    expect(values).toEqual({
      cliId: CLINIC.cliId,
      name: 'Clínica Huellitas',
      taxId: '900555666-1',
      address: 'Carrera 43A # 1-50',
      city: 'Envigado',
      phone: '6043332211',
      email: '',
      timezone: 'America/Bogota'
    });
    expect(api.getClinicAPI).toHaveBeenCalledWith(CLINIC.cliId);
    expect(api.createClinicAPI).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });
});
