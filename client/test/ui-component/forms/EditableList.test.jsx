import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EditableList from 'ui-component/forms/EditableList';
import TextInput from 'ui-component/forms/TextInput';
import MoneyField from 'ui-component/forms/MoneyField';
import { renderInForm } from '../../helpers/render';

const columns = [
  { name: 'description', label: 'Descripción', render: (props) => <TextInput {...props} rules={{ required: 'Escribe la descripción.' }} /> },
  { name: 'amount', label: 'Valor', width: '160px', render: (props) => <MoneyField {...props} /> }
];

const renderList = (props = {}, items = []) =>
  renderInForm(
    <EditableList name="items" title="Ítems" columns={columns} newRow={{ description: '', amount: '' }} addLabel="Agregar ítem" rowLabel="Ítem" {...props} />,
    { defaultValues: { items } }
  );

describe('EditableList', () => {
  it('muestra el texto de vacío y agrega una fila que queda en el formulario', async () => {
    const { form } = renderList();
    expect(screen.getByText('Todavía no hay filas.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Agregar ítem' }));
    const row = screen.getByRole('group', { name: 'Ítem 1' });
    await userEvent.type(within(row).getByLabelText(/Descripción/), 'Cuota de manejo');
    await userEvent.type(within(row).getByLabelText('Valor'), '1.500,5');

    expect(form.values().items).toEqual([{ description: 'Cuota de manejo', amount: '1500.50' }]);
  });

  it('quita la fila indicada y conserva las demás', async () => {
    const { form } = renderList({}, [
      { itemId: 7, description: 'Uno', amount: '10.00' },
      { itemId: 8, description: 'Dos', amount: '20.00' }
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ítem 1' }));
    expect(form.values().items).toEqual([{ itemId: 8, description: 'Dos', amount: '20.00' }]);
    expect(screen.getByRole('group', { name: 'Ítem 1' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ítem 2' })).not.toBeInTheDocument();
  });

  it('valida los campos de cada fila', async () => {
    const { form } = renderList({}, [{ description: '', amount: '' }]);
    await act(() => form.submit());
    expect(await screen.findByText('Escribe la descripción.')).toBeInTheDocument();
  });

  it('exige el mínimo de filas y no deja quitar por debajo de él', async () => {
    const { form } = renderList({ min: 1, minMessage: 'Agrega al menos un ítem.' }, [{ description: 'Uno', amount: '' }]);
    expect(screen.getByRole('button', { name: 'Quitar ítem 1' })).toBeDisabled();

    const empty = renderList({ min: 1, minMessage: 'Agrega al menos un ítem.' });
    await act(() => empty.form.methods.handleSubmit(() => {})());
    expect(await screen.findByRole('alert')).toHaveTextContent('Agrega al menos un ítem.');
    expect(form.values().items).toHaveLength(1);
  });

  it('oculta agregar al llegar al máximo', () => {
    renderList({ max: 1 }, [{ description: 'Uno', amount: '' }]);
    expect(screen.queryByRole('button', { name: 'Agregar ítem' })).not.toBeInTheDocument();
  });

  it('sin permiso no muestra agregar ni quitar', () => {
    renderList({ canAdd: false, canRemove: false }, [{ description: 'Uno', amount: '' }]);
    expect(screen.queryByRole('button', { name: 'Agregar ítem' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar/ })).not.toBeInTheDocument();
  });
});
