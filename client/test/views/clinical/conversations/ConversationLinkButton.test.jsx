// "Ver conversación de WhatsApp" en las fichas (ADR-0023, decisión 4): solo con el permiso de ver la
// bandeja y si hay una conversación; lleva a la bandeja con ella abierta.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../../helpers/render';

const api = vi.hoisted(() => ({ findConversationAPI: vi.fn() }));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('api/requests/conversationsApi', () => api);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => navigate }));

const { default: ConversationLinkButton } = await import('views/clinical/conversations/components/ConversationLinkButton');

const setup = (props) => render(<ConversationLinkButton {...props} />, { wrapper: AppProviders });

describe('ConversationLinkButton (ADR-0023)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set(['clinical.conversations.view']);
  });

  it('con una conversación de la mascota aparece y lleva a la bandeja', async () => {
    api.findConversationAPI.mockResolvedValue({ data: { cnvId: 'c-1' } });
    setup({ petId: 'p-1' });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver conversación de WhatsApp' }));
    expect(api.findConversationAPI).toHaveBeenCalledWith({ petId: 'p-1' });
    expect(navigate).toHaveBeenCalledWith('/clinical/conversations?cnvId=c-1');
  });

  it('sin conversación no aparece', async () => {
    api.findConversationAPI.mockResolvedValue({ data: { cnvId: null } });
    setup({ ownId: 'o-1' });
    await waitFor(() => expect(api.findConversationAPI).toHaveBeenCalledWith({ ownId: 'o-1' }));
    expect(screen.queryByRole('button', { name: 'Ver conversación de WhatsApp' })).not.toBeInTheDocument();
  });

  it('sin el permiso de ver la bandeja ni pregunta', () => {
    permissions.allowed = new Set();
    setup({ ownId: 'o-1' });
    expect(api.findConversationAPI).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Ver conversación de WhatsApp' })).not.toBeInTheDocument();
  });
});
