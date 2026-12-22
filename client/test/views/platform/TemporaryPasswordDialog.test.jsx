import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../helpers/render';

// Valor de prueba armado por partes: no es una credencial real.
const TEMP = ['Tmp', '9xYz', '42'].join('-');

vi.mock('services/ToastService', () => ({ showError: vi.fn() }));

const { default: TemporaryPasswordDialog } = await import('views/platform/clinics/components/TemporaryPasswordDialog');

const CREDENTIALS = { adminEmail: 'ana@huellitas.co', temporaryPassword: TEMP };

describe('TemporaryPasswordDialog (ADR-0015)', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  let writeText;

  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete navigator.clipboard;
  });

  it('muestra el correo y la contraseña temporal, avisa que no se repite y permite copiarla', async () => {
    renderWithProviders(<TemporaryPasswordDialog credentials={CREDENTIALS} onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog', { name: 'Acceso del administrador' });
    expect(dialog).toHaveTextContent('ana@huellitas.co');
    expect(screen.getByTestId('temporary-password')).toHaveTextContent(TEMP);
    expect(dialog).toHaveTextContent('no se volverá a mostrar');
    expect(dialog).toHaveTextContent('le pedirá cambiarla');
    fireEvent.click(screen.getByRole('button', { name: 'Copiar contraseña' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(TEMP));
  });

  it('solo se cierra con "Ya la guardé"', async () => {
    const onClose = vi.fn();
    renderWithProviders(<TemporaryPasswordDialog credentials={CREDENTIALS} onClose={onClose} />);
    const dialog = await screen.findByRole('dialog', { name: 'Acceso del administrador' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ya la guardé' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('sin credenciales no se muestra', () => {
    renderWithProviders(<TemporaryPasswordDialog credentials={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
