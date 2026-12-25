import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LabelValue from 'ui-component/display/LabelValue';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import StatCard from 'ui-component/display/StatCard';
import UserAvatar from 'ui-component/display/UserAvatar';
import { renderWithProviders } from '../../helpers/render';

describe('LabelValue', () => {
  it('muestra "—" cuando no hay valor, nunca un hueco', () => {
    renderWithProviders(
      <>
        <LabelValue label="Teléfono" value={null} />
        <LabelValue label="Nombre" value="Ana" />
      </>
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });
});

describe('EmptyState y ErrorState', () => {
  it('el vacío explica por qué y ofrece la acción', () => {
    renderWithProviders(<EmptyState title="Todavía no hay registros" description="Crea el primero." action={<button type="button">Crear</button>} />);
    expect(screen.getByText('Todavía no hay registros')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear' })).toBeInTheDocument();
  });

  it('el error se anuncia como alerta y "Reintentar" vuelve a pedir', async () => {
    const onRetry = vi.fn();
    renderWithProviders(<ErrorState message="Sin conexión." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión.');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('Spinner', () => {
  it('anuncia la carga al lector de pantalla', () => {
    renderWithProviders(<Spinner label="Guardando…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Guardando…');
  });
});

describe('StatCard', () => {
  it('muestra la cifra y la variación con texto', () => {
    renderWithProviders(<StatCard title="Usuarios" value="1.284" trend="up" trendLabel="+8 %" caption="vs. mes anterior" />);
    expect(screen.getByText('1.284')).toBeInTheDocument();
    expect(screen.getByText('+8 %')).toBeInTheDocument();
  });

  it('mientras carga no muestra la cifra', () => {
    renderWithProviders(<StatCard title="Usuarios" value="1.284" loading />);
    expect(screen.queryByText('1.284')).not.toBeInTheDocument();
  });
});

describe('UserAvatar', () => {
  it('muestra las iniciales y el nombre como texto alternativo', () => {
    renderWithProviders(<UserAvatar name="María" lastname="Pérez" />);
    expect(screen.getByText('MP')).toBeInTheDocument();
  });

  it('con src muestra la foto con el nombre como texto alternativo', () => {
    renderWithProviders(<UserAvatar name="Lucas" src="blob:foto" />);
    expect(screen.getByRole('img', { name: 'Lucas' })).toHaveAttribute('src', 'blob:foto');
  });
});
