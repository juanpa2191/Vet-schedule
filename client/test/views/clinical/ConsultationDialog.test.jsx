import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ saveConsultationAPI: vi.fn(), closeConsultationAPI: vi.fn(), correctConsultationAPI: vi.fn() }));
vi.mock('api/requests/consultationsApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: ConsultationDialog } = await import('views/clinical/consultations/components/ConsultationDialog');

const setup = (target) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<ConsultationDialog ref={ref} onSaved={onSaved} />);
  act(() => ref.current.open(target));
  return { onSaved };
};

describe('ConsultationDialog (ADR-0010)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('crea con la mascota, el peso como texto canónico, los doce sistemas y una clave; "Guardar y cerrar" firma después', async () => {
    api.saveConsultationAPI.mockResolvedValue({ data: { message: 'Consulta creada.', clrId: 'c-1' } });
    api.closeConsultationAPI.mockResolvedValue({ data: { message: 'Consulta cerrada.' } });
    const { onSaved } = setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Nueva consulta' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Motivo de consulta' }), 'Vómito');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Peso/ }), '12,5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(api.closeConsultationAPI).toHaveBeenCalled());
    const [values, key] = api.saveConsultationAPI.mock.calls[0];
    expect(values).toMatchObject({ petId: 'p-1', reason: 'Vómito', weightKg: '12.500' });
    expect(values.exams).toHaveLength(12);
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(api.closeConsultationAPI.mock.calls[0][0]).toBe('c-1');
    expect(onSaved).toHaveBeenCalledWith('c-1');
  });

  it('corregir pide el motivo de la corrección antes de mandar', async () => {
    api.correctConsultationAPI.mockResolvedValue({ data: { message: 'Consulta corregida.' } });
    setup({ mode: 'correct', clrId: 'c-1', consultation: { reason: 'Vómito', weightKg: '12.500', exams: [] } });
    const dialog = await screen.findByRole('dialog', { name: 'Corregir consulta' });
    expect(within(dialog).queryByRole('button', { name: 'Guardar y cerrar' })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }));
    expect(await within(dialog).findByText('Falta el motivo de la corrección.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Motivo de la corrección/ }), 'Peso mal digitado');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }));
    await waitFor(() => expect(api.correctConsultationAPI).toHaveBeenCalled());
    expect(api.correctConsultationAPI.mock.calls[0][0]).toMatchObject({
      clrId: 'c-1',
      correctionReason: 'Peso mal digitado',
      reason: 'Vómito',
      weightKg: '12.500'
    });
  });
});
