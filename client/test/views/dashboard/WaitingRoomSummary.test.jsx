// Sala de espera en el inicio (ADR-0022, decisión 6): solo aparece si alguien espera.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ listWaitingRoomAPI: vi.fn() }));
vi.mock('api/requests/appointmentsApi', () => api);
vi.mock('api/requests/petsApi', () => ({ paginationPetsAPI: vi.fn() }));

const { default: WaitingRoomSummary } = await import('views/dashboard/components/WaitingRoomSummary');

const renderCard = () =>
  render(
    <MemoryRouter>
      <AppProviders>
        <WaitingRoomSummary />
      </AppProviders>
    </MemoryRouter>
  );

describe('WaitingRoomSummary (ADR-0022)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dice cuántos esperan, la espera más larga y las urgentes, con el enlace a la sala', async () => {
    api.listWaitingRoomAPI.mockResolvedValue({ data: { waitingCount: 3, longestWaitMinutes: 65, waiting: [{ urgent: true }, { urgent: false }, { urgent: false }] } });
    renderCard();
    expect(await screen.findByText('3 mascotas en la sala de espera')).toBeInTheDocument();
    expect(screen.getByText('La espera más larga: 1 h 5 min')).toBeInTheDocument();
    expect(screen.getByText('Una urgente')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a la sala' })).toHaveAttribute('href', '/clinical/waitingRoom');
  });

  it('sin nadie esperando no aparece', async () => {
    api.listWaitingRoomAPI.mockResolvedValue({ data: { waitingCount: 0, longestWaitMinutes: 0, waiting: [] } });
    const { container } = renderCard();
    await waitFor(() => expect(api.listWaitingRoomAPI).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
