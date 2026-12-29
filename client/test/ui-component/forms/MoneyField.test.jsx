import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MeasureField from 'ui-component/forms/MeasureField';
import MoneyField from 'ui-component/forms/MoneyField';
import PercentField from 'ui-component/forms/PercentField';
import { renderInForm } from '../../helpers/render';

describe('MoneyField (DEC-024)', () => {
  it('guarda el texto canónico y lo muestra formateado al salir', async () => {
    const { form } = renderInForm(<MoneyField name="amount" label="Valor" />, { defaultValues: { amount: '' } });
    const input = screen.getByLabelText('Valor');
    await userEvent.type(input, '1.234,5');
    expect(form.values().amount).toBe('1234.50');
    await userEvent.tab();
    expect(input).toHaveValue('1.234,50');
  });

  it('muestra el valor inicial formateado y lo deja editar con coma', async () => {
    renderInForm(<MoneyField name="amount" label="Valor" />, { defaultValues: { amount: '1234567.5' } });
    const input = screen.getByLabelText('Valor');
    expect(input).toHaveValue('1.234.567,50');
    await userEvent.click(input);
    expect(input).toHaveValue('1234567,5');
  });

  it('marca inválido un importe con más de dos decimales', async () => {
    const { form } = renderInForm(<MoneyField name="amount" label="Valor" />, { defaultValues: { amount: '' } });
    await userEvent.type(screen.getByLabelText('Valor'), '12,345');
    expect(form.values().amount).toBeNull();
    await act(() => form.submit());
    expect(await screen.findByText('Escribe un importe válido, con máximo dos decimales.')).toBeInTheDocument();
  });
});

describe('punto decimal al escribir (ADR-0024)', () => {
  it('12.5 en una medida de tres decimales queda 12.500', async () => {
    const { form } = renderInForm(<MeasureField name="weight" label="Peso" scale={3} />, { defaultValues: { weight: '' } });
    await userEvent.type(screen.getByLabelText('Peso'), '12.5');
    expect(form.values().weight).toBe('12.500');
  });

  it('1500.50 en un importe queda 1500.50', async () => {
    const { form } = renderInForm(<MoneyField name="amount" label="Valor" />, { defaultValues: { amount: '' } });
    await userEvent.type(screen.getByLabelText('Valor'), '1500.50');
    expect(form.values().amount).toBe('1500.50');
  });
});

describe('PercentField', () => {
  it('rechaza un porcentaje mayor que el máximo', async () => {
    const { form } = renderInForm(<PercentField name="rate" label="Tasa" />, { defaultValues: { rate: '' } });
    await userEvent.type(screen.getByLabelText('Tasa'), '100,5');
    expect(form.values().rate).toBe('100.50');
    await act(() => form.submit());
    expect(await screen.findByText('El máximo es 100 %.')).toBeInTheDocument();
  });
});
