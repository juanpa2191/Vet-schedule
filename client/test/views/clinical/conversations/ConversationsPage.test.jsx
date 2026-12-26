// Bandeja de WhatsApp (ADR-0023): pestañas con conteo, abrir con ?cnvId=, burbujas con su estado y
// "Reintentar", caja de respuesta con Idempotency-Key, ventana cerrada con "Enviar plantilla", botón de
// simular solo con el proveedor simulado y estado vacío sin número conectado.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const api = vi.hoisted(() => ({
  getWhatsappAccountAPI: vi.fn(),
  paginationConversationsAPI: vi.fn(),
  getConversationAPI: vi.fn(),
  getMessageFileAPI: vi.fn(),
  sendMessageAPI: vi.fn(),
  sendResumeTemplateAPI: vi.fn(),
  retryMessageAPI: vi.fn(),
  simulateInboundAPI: vi.fn(),
  closeConversationAPI: vi.fn(),
  reopenConversationAPI: vi.fn(),
  linkConversationAPI: vi.fn(),
  assignConversationAPI: vi.fn(),
  getAssigneesSelectAPI: vi.fn()
}));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const toast = vi.hoisted(() => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock('api/requests/conversationsApi', () => api);
const owners = vi.hoisted(() => ({ getOwnerAPI: vi.fn(), getOwnersSelectAPI: vi.fn() }));
vi.mock('api/requests/ownersApi', () => owners);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => toast);

const { default: ConversationsPage } = await import('views/clinical/conversations/ConversationsPage');

const ACCOUNT = {
  connected: true,
  state: 'ACTIVE',
  provider: 'SIMULATED',
  simulated: true,
  displayPhone: '+573001234567',
  simulationAllowed: true,
  providers: []
};
const conversation = (cnvId, extra = {}) => ({
  cnvId,
  contact: '+573001112233',
  contactName: 'Olguita',
  ownId: 'o-1',
  ownerName: 'Olga Ruiz',
  petId: 'p-1',
  petName: 'Luna',
  assignedUseId: null,
  assignedName: null,
  state: 'OPEN',
  lastInboundAt: '2026-12-26T14:00:00Z',
  lastMessageAt: '2026-12-26T14:00:00Z',
  lastPreview: 'Hola, ¿tienen cita mañana?',
  unread: 2,
  windowOpen: true,
  ...extra
});
const LIST = {
  results: [
    conversation('c-1'),
    conversation('c-2', {
      ownId: null,
      ownerName: null,
      petId: null,
      petName: null,
      contactName: 'Pedro',
      unread: 0,
      lastPreview: 'Buenas'
    })
  ],
  total: 2,
  counts: { open: 2, unread: 1, unidentified: 1, mine: 0, closed: 3 }
};
const message = (cmsId, extra = {}) => ({
  cmsId,
  direction: 'IN',
  type: 'TEXT',
  text: 'Hola, ¿tienen cita mañana?',
  state: 'RECEIVED',
  error: null,
  fromPhone: false,
  at: '2026-12-26T14:00:00Z',
  authorUseId: null,
  authorName: null,
  remId: null,
  file: null,
  ...extra
});
const DETAIL = {
  ...conversation('c-1', { unread: 0 }),
  windowEndsAt: '2026-12-27T14:00:00Z',
  resumeTemplate: { allowed: true, reason: null },
  messages: [
    message('m-1'),
    message('m-2', { direction: 'OUT', text: 'Sí, a las 10.', state: 'READ', authorName: 'Vera Vet' }),
    message('m-3', { direction: 'OUT', text: 'Te confirmo.', state: 'FAILED', error: 'Número no válido', authorName: 'Vera Vet' }),
    message('m-4', { direction: 'OUT', type: 'TEMPLATE', text: 'Recordatorio de cita', state: 'DELIVERED', remId: 'r-1' }),
    message('m-5', { direction: 'OUT', text: 'Respondido en el celular', state: 'SENT', fromPhone: true }),
    message('m-6', { direction: 'OUT', type: 'TEMPLATE', text: 'Recordatorio de vacuna', state: 'FAILED', error: 'Rechazo', remId: 'r-2' })
  ]
};

const setup = (path = '/clinical/conversations') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <ConfirmProvider>
          <ConversationsPage />
        </ConfirmProvider>
      </AppProviders>
    </MemoryRouter>
  );

describe('ConversationsPage (ADR-0023)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set([
      'clinical.conversations.view',
      'clinical.conversations.reply',
      'clinical.conversations.manage',
      'clinical.owners.view',
      'clinical.pets.view'
    ]);
    api.getWhatsappAccountAPI.mockResolvedValue({ data: ACCOUNT });
    api.paginationConversationsAPI.mockResolvedValue({ data: LIST });
    api.getConversationAPI.mockResolvedValue({ data: DETAIL });
    owners.getOwnersSelectAPI.mockResolvedValue({ data: [{ value: 'o-1', label: 'Olga Ruiz · CC 123' }] });
    owners.getOwnerAPI.mockResolvedValue({
      data: { ownId: 'o-1', pets: [{ petId: 'p-1', name: 'Luna', recordNumber: 7, deceasedAt: null }] }
    });
  });

  it('muestra las pestañas con su conteo y las conversaciones; cambiar de pestaña vuelve a pedir el listado', async () => {
    setup();
    expect(await screen.findByRole('tab', { name: 'Abiertas (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sin leer (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sin identificar (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Asignadas a mí (0)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cerradas (3)' })).toBeInTheDocument();
    const items = screen.getAllByTestId('conversation-item');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Olga Ruiz')).toBeInTheDocument();
    expect(within(items[0]).getByText('2 sin leer')).toBeInTheDocument();
    expect(within(items[1]).getByText('Sin identificar')).toBeInTheDocument();
    expect(api.paginationConversationsAPI).toHaveBeenLastCalledWith(expect.objectContaining({ tab: 'open', first: 0, rows: 20 }));
    await userEvent.click(screen.getByRole('tab', { name: 'Cerradas (3)' }));
    await waitFor(() => expect(api.paginationConversationsAPI).toHaveBeenLastCalledWith(expect.objectContaining({ tab: 'closed' })));
  });

  it('?cnvId= abre la conversación con sus mensajes, estados, autores y enlaces a las fichas', async () => {
    setup('/clinical/conversations?cnvId=c-1');
    const panel = await screen.findByRole('region', { name: 'Conversación con Olga Ruiz' });
    expect(api.getConversationAPI).toHaveBeenCalledWith('c-1');
    expect(within(panel).getByRole('link', { name: 'Olga Ruiz' })).toHaveAttribute('href', '/clinical/owners?ownId=o-1');
    expect(within(panel).getByRole('link', { name: 'Luna' })).toHaveAttribute('href', '/clinical/pets?petId=p-1');
    const bubbles = within(panel).getAllByTestId('message-bubble');
    expect(bubbles.map((bubble) => bubble.dataset.direction)).toEqual(['IN', 'OUT', 'OUT', 'OUT', 'OUT', 'OUT']);
    expect(within(bubbles[1]).getByText('Leído')).toBeInTheDocument();
    expect(within(bubbles[1]).getByText('Vera Vet')).toBeInTheDocument();
    expect(within(bubbles[2]).getByText('No se envió')).toBeInTheDocument();
    expect(within(bubbles[2]).getByText('Número no válido')).toBeInTheDocument();
    expect(within(bubbles[3]).getByText('Plantilla')).toBeInTheDocument();
    expect(within(bubbles[3]).getByText('Recordatorio')).toBeInTheDocument();
    expect(within(bubbles[4]).getByText('Desde el celular')).toBeInTheDocument();
    for (const label of ['Ligar', 'Asignar', 'Cerrar']) expect(within(panel).getByRole('button', { name: label })).toBeInTheDocument();
  });

  it('Ligar guarda el propietario y la mascota; Asignar vacío quita la asignación; Cerrar cierra', async () => {
    api.linkConversationAPI.mockResolvedValue({ data: { message: 'Conversación ligada.' } });
    api.getAssigneesSelectAPI.mockResolvedValue({ data: [{ value: 'u-1', label: 'Vera Vet' }] });
    api.assignConversationAPI.mockResolvedValue({ data: { message: 'Asignación actualizada.' } });
    api.closeConversationAPI.mockResolvedValue({ data: { message: 'Conversación cerrada.' } });
    setup('/clinical/conversations?cnvId=c-1');
    const panel = await screen.findByRole('region', { name: 'Conversación con Olga Ruiz' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Ligar' }));
    const link = await screen.findByRole('dialog', { name: 'Ligar a un propietario' });
    await waitFor(() => expect(owners.getOwnerAPI).toHaveBeenCalledWith('o-1'));
    await userEvent.click(within(link).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.linkConversationAPI).toHaveBeenCalledWith({ cnvId: 'c-1', ownId: 'o-1', petId: 'p-1' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ligar a un propietario' })).not.toBeInTheDocument());

    await userEvent.click(within(panel).getByRole('button', { name: 'Asignar' }));
    const assign = await screen.findByRole('dialog', { name: 'Asignar la conversación' });
    await waitFor(() => expect(api.getAssigneesSelectAPI).toHaveBeenCalled());
    await userEvent.click(within(assign).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.assignConversationAPI).toHaveBeenCalledWith('c-1', null));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Asignar la conversación' })).not.toBeInTheDocument());

    await userEvent.click(within(panel).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(api.closeConversationAPI).toHaveBeenCalledWith('c-1'));
  });

  it('"Reintentar" vuelve a enviar el mensaje que no salió; un recordatorio fallido no lo ofrece', async () => {
    api.retryMessageAPI.mockResolvedValue({ data: { message: 'Mensaje enviado.', cmsId: 'm-3', state: 'SENT', error: null } });
    setup('/clinical/conversations?cnvId=c-1');
    await screen.findByText('Recordatorio de vacuna');
    expect(screen.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(api.retryMessageAPI).toHaveBeenCalledWith('m-3'));
    expect(toast.showSuccess).toHaveBeenCalledWith('Mensaje enviado.');
  });

  it('enviar usa una clave por mensaje: la misma al reintentar tras un error y otra nueva después de enviar', async () => {
    api.sendMessageAPI
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValue({ data: { message: 'Mensaje enviado.', cmsId: 'm-9', state: 'SENT', error: null } });
    setup('/clinical/conversations?cnvId=c-1');
    const box = await screen.findByRole('textbox', { name: 'Mensaje' });
    await userEvent.type(box, 'Hola Olga');
    expect(screen.getByText('9/4096')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(api.sendMessageAPI).toHaveBeenCalledTimes(1));
    expect(box).toHaveValue('Hola Olga');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(api.sendMessageAPI).toHaveBeenCalledTimes(2));
    const [firstCall, secondCall] = api.sendMessageAPI.mock.calls;
    expect(firstCall[0]).toEqual({ cnvId: 'c-1', text: 'Hola Olga' });
    expect(firstCall[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(secondCall[1]).toBe(firstCall[1]);
    await waitFor(() => expect(box).toHaveValue(''));
    await userEvent.type(box, 'Otro');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(api.sendMessageAPI).toHaveBeenCalledTimes(3));
    expect(api.sendMessageAPI.mock.calls[2][1]).not.toBe(firstCall[1]);
  });

  it('con la ventana cerrada bloquea la caja y ofrece la plantilla', async () => {
    api.getConversationAPI.mockResolvedValue({ data: { ...DETAIL, windowOpen: false } });
    api.sendResumeTemplateAPI.mockResolvedValue({ data: { message: 'Plantilla enviada.', cmsId: 'm-10', state: 'SENT', error: null } });
    setup('/clinical/conversations?cnvId=c-1');
    expect(await screen.findByText(/Pasaron más de 24 horas desde el último mensaje/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Mensaje' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar plantilla' }));
    await waitFor(() => expect(api.sendResumeTemplateAPI).toHaveBeenCalledWith('c-1', expect.stringMatching(/^[0-9a-f-]{36}$/)));
  });

  it('la plantilla queda deshabilitada con el motivo cuando no se puede enviar', async () => {
    api.getConversationAPI.mockResolvedValue({
      data: {
        ...DETAIL,
        windowOpen: false,
        resumeTemplate: { allowed: false, reason: 'El propietario no autorizó WhatsApp en su consentimiento de datos.' }
      }
    });
    setup('/clinical/conversations?cnvId=c-1');
    expect(await screen.findByRole('button', { name: 'Enviar plantilla' })).toBeDisabled();
    expect(screen.getByText('El propietario no autorizó WhatsApp en su consentimiento de datos.')).toBeInTheDocument();
  });

  it('sin permiso de contestar ni de gestionar no hay caja ni acciones', async () => {
    permissions.allowed = new Set(['clinical.conversations.view']);
    setup('/clinical/conversations?cnvId=c-1');
    const panel = await screen.findByRole('region', { name: 'Conversación con Olga Ruiz' });
    expect(within(panel).queryByRole('textbox', { name: 'Mensaje' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Ligar' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    // Sin permiso de ver propietarios ni mascotas, el nombre va sin enlace.
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument();
    expect(within(panel).getByText(/Propietario: Olga Ruiz/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Simular mensaje del propietario' })).not.toBeInTheDocument();
  });

  it('"Simular mensaje del propietario" solo con el proveedor simulado y abre la conversación creada', async () => {
    api.simulateInboundAPI.mockResolvedValue({ data: { message: 'Mensaje simulado recibido.', cnvId: 'c-1' } });
    setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Simular mensaje del propietario' }));
    const dialog = await screen.findByRole('dialog', { name: 'Simular mensaje del propietario' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Celular del propietario/ }), '3001112233');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Mensaje/ }), 'Hola');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simular' }));
    await waitFor(() => expect(api.simulateInboundAPI).toHaveBeenCalledWith({ from: '3001112233', name: null, text: 'Hola' }));
    await waitFor(() => expect(api.getConversationAPI).toHaveBeenCalledWith('c-1'));
  });

  it('sin el proveedor simulado no aparece el botón de simular', async () => {
    api.getWhatsappAccountAPI.mockResolvedValue({ data: { ...ACCOUNT, simulated: false } });
    setup();
    await screen.findByRole('tab', { name: 'Abiertas (2)' });
    expect(screen.queryByRole('button', { name: 'Simular mensaje del propietario' })).not.toBeInTheDocument();
  });

  it('sin número conectado ni conversaciones muestra el estado vacío con el camino a Datos de la clínica', async () => {
    permissions.allowed.add('clinical.conversations.settings');
    api.getWhatsappAccountAPI.mockResolvedValue({ data: { ...ACCOUNT, connected: false, state: 'DISCONNECTED' } });
    api.paginationConversationsAPI.mockResolvedValue({
      data: { results: [], total: 0, counts: { open: 0, unread: 0, unidentified: 0, mine: 0, closed: 0 } }
    });
    setup();
    expect(await screen.findByText('La clínica no tiene WhatsApp conectado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Datos de la clínica' })).toHaveAttribute('href', '/admin/clinicSettings');
  });
});
