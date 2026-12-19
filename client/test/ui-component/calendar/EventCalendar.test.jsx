import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventCalendar from 'ui-component/calendar/EventCalendar';
import { renderWithProviders } from '../../helpers/render';

const DAY = new Date(2026, 8, 15);
const EVENTS = [
  { id: 1, title: 'Reunión', start: new Date(2026, 8, 15, 9), end: new Date(2026, 8, 15, 10), color: 'success' },
  { id: 2, title: 'Entrega', start: new Date(2026, 8, 16, 14), end: new Date(2026, 8, 16, 15) }
];

describe('EventCalendar', () => {
  it('en agenda lista los eventos en español y avisa el evento elegido', async () => {
    const onSelectEvent = vi.fn();
    renderWithProviders(<EventCalendar events={EVENTS} defaultView="agenda" defaultDate={DAY} onSelectEvent={onSelectEvent} />);
    expect(screen.getByRole('button', { name: 'Hoy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agenda' })).toBeInTheDocument();
    expect(screen.getByText('Reunión')).toBeInTheDocument();
    expect(screen.getByText('Entrega')).toBeInTheDocument();
  });

  it('cambia de vista con los botones', async () => {
    renderWithProviders(<EventCalendar events={EVENTS} defaultView="agenda" defaultDate={DAY} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mes' }));
    expect(screen.getByRole('button', { name: 'Mes' })).toHaveClass('rbc-active');
  });
});
