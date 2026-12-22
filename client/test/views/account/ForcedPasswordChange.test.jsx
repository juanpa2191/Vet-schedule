import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const auth = vi.hoisted(() => ({
  verifyTokenAPI: vi.fn(),
  updatePasswordAPI: vi.fn(),
  loginAPI: vi.fn(),
  logoutAPI: vi.fn(),
  updateThemeModeAPI: vi.fn()
}));
vi.mock('api/requests/authApi', () => auth);
const permissions = vi.hoisted(() => ({ getPermissionsCatalogAPI: vi.fn() }));
vi.mock('api/requests/permissionsApi', () => permissions);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { AuthProvider } = await import('contexts/AuthContext');
const { default: ForcedPasswordChange } = await import('views/account/ForcedPasswordChange');
const { default: ChangePasswordDialog } = await import('views/account/ChangePasswordDialog');

const session = (mustChangePassword) => ({
  data: { user: { useId: 'u-1', name: 'Ana', lastname: 'Gómez', mustChangePassword }, themeMode: 'light', permissions: [] }
});

const fillPasswords = async () => {
  await userEvent.type(screen.getByLabelText(/Contraseña temporal/), 'Tmp-9xYz-42');
  await userEvent.type(screen.getByLabelText(/^Contraseña nueva/), 'Nueva2026');
  await userEvent.type(screen.getByLabelText(/^Repite la contraseña nueva/), 'Nueva2026');
};

describe('Cambio obligatorio de la contraseña temporal (ADR-0015)', () => {
  // La sesión que responde el servidor: la bandera baja solo cuando el cambio de contraseña tuvo éxito.
  const server = { mustChangePassword: true };

  beforeEach(() => {
    vi.clearAllMocks();
    server.mustChangePassword = true;
    permissions.getPermissionsCatalogAPI.mockResolvedValue({ data: {} });
    auth.verifyTokenAPI.mockImplementation(() => Promise.resolve(session(server.mustChangePassword)));
  });

  it('no se puede cerrar y, al cambiarla, refresca la sesión y desaparece', async () => {
    auth.updatePasswordAPI.mockImplementation(() => {
      server.mustChangePassword = false;
      return Promise.resolve({ data: { message: 'Contraseña actualizada.' } });
    });
    renderWithProviders(
      <AuthProvider>
        <ForcedPasswordChange />
      </AuthProvider>
    );
    const dialog = await screen.findByRole('dialog', { name: 'Cambia tu contraseña' });
    expect(dialog).toHaveTextContent('Tu contraseña es temporal. Cámbiala para continuar.');
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Cambia tu contraseña' })).toBeInTheDocument();

    await fillPasswords();
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar y continuar' }));
    await waitFor(() => expect(auth.updatePasswordAPI).toHaveBeenCalledWith('Tmp-9xYz-42', 'Nueva2026'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cambia tu contraseña' })).not.toBeInTheDocument());
  });

  it('si el cambio falla sigue abierto', async () => {
    auth.updatePasswordAPI.mockRejectedValue(new Error('incorrecta'));
    renderWithProviders(
      <AuthProvider>
        <ForcedPasswordChange />
      </AuthProvider>
    );
    await screen.findByRole('dialog', { name: 'Cambia tu contraseña' });
    await fillPasswords();
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar y continuar' }));
    await waitFor(() => expect(auth.updatePasswordAPI).toHaveBeenCalled());
    expect(screen.getByRole('dialog', { name: 'Cambia tu contraseña' })).toBeInTheDocument();
  });

  it('sin contraseña temporal no se muestra', async () => {
    server.mustChangePassword = false;
    renderWithProviders(
      <AuthProvider>
        <ForcedPasswordChange />
      </AuthProvider>
    );
    await waitFor(() => expect(auth.verifyTokenAPI).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('el uso normal del diálogo se sigue pudiendo cerrar', async () => {
    const onClose = vi.fn();
    renderWithProviders(<ChangePasswordDialog open onClose={onClose} />);
    const dialog = await screen.findByRole('dialog', { name: 'Cambiar contraseña' });
    expect(dialog).not.toHaveTextContent('Tu contraseña es temporal');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
  });
});
