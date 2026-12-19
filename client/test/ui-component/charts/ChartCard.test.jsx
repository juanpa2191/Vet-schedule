import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import ChartCard from 'ui-component/charts/ChartCard';
import { renderWithProviders } from '../../helpers/render';

describe('ChartCard', () => {
  it('sin datos explica por qué', () => {
    renderWithProviders(<ChartCard title="Ventas" type="bar" labels={[]} series={[{ label: 'Ventas', data: [] }]} />);
    expect(screen.getByText('Ventas')).toBeInTheDocument();
    expect(screen.getByText('Todavía no hay datos para este gráfico.')).toBeInTheDocument();
  });

  it('con datos dibuja el gráfico (sin mensaje de vacío)', () => {
    renderWithProviders(<ChartCard title="Por perfil" type="donut" data={[{ label: 'A', value: 3 }]} />);
    expect(screen.queryByText('Todavía no hay datos para este gráfico.')).not.toBeInTheDocument();
  });
});
