// Menú (ADR-0023, decisión 9): la página WhatsApp muestra cuántas conversaciones tienen mensajes sin
// leer; las demás páginas no piden nada.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../helpers/render';

const api = vi.hoisted(() => ({ getUnreadConversationsCountAPI: vi.fn() }));
vi.mock('api/requests/conversationsApi', () => api);

const { default: MenuList } = await import('layout/MainLayout/Sidebar/MenuList');
const { UNREAD_CHANGED_EVENT } = await import('views/clinical/conversations/conversationsTerms');

const menu = (children) => [{ id: 200, title: 'Pacientes', children }];
const AGENDA = { id: 210, title: 'Agenda', url: '/clinical/appointments', icon: 'CalendarMonth' };
const WHATSAPP = { id: 330, title: 'WhatsApp', url: '/clinical/conversations', icon: 'WhatsApp' };

const setup = (items) =>
  render(
    <MemoryRouter>
      <AppProviders>
        <MenuList menu={menu(items)} />
      </AppProviders>
    </MemoryRouter>
  );

describe('MenuList: contador de WhatsApp', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra las conversaciones sin leer y se actualiza cuando la bandeja avisa', async () => {
    api.getUnreadConversationsCountAPI.mockResolvedValueOnce({ data: { count: 3 } }).mockResolvedValue({ data: { count: 1 } });
    setup([AGENDA, WHATSAPP]);
    expect(await screen.findByRole('link', { name: 'WhatsApp, 3 conversaciones sin leer' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event(UNREAD_CHANGED_EVENT)));
    expect(await screen.findByRole('link', { name: 'WhatsApp, 1 conversación sin leer' })).toBeInTheDocument();
  });

  it('sin la página WhatsApp en el menú no pide el contador', async () => {
    setup([AGENDA]);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument());
    expect(api.getUnreadConversationsCountAPI).not.toHaveBeenCalled();
  });
});
