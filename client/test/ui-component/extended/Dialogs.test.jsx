import { describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BaseDialog from 'ui-component/extended/BaseDialog';
import MasterDialog from 'ui-component/extended/MasterDialog';
import StatusTabs from 'ui-component/extended/StatusTabs';
import { renderWithProviders } from '../../helpers/render';

describe('BaseDialog', () => {
  it('guardar un diálogo abierto desde otro no envía el de atrás (DEC-052)', () => {
    const outer = vi.fn((e) => e.preventDefault());
    const inner = vi.fn((e) => e.preventDefault());
    renderWithProviders(
      <BaseDialog open title="Padre" onClose={vi.fn()} onSubmit={outer}>
        <BaseDialog open title="Hijo" onClose={vi.fn()} onSubmit={inner} submitText="Guardar hijo">
          contenido
        </BaseDialog>
      </BaseDialog>
    );
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar hijo' }).closest('form'));
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('MasterDialog (DEC-021)', () => {
  const FIELDS = [{ name: 'name', label: 'Nombre', required: true }];

  it('crea con clave de idempotencia y avisa lo creado', async () => {
    const api = { save: vi.fn().mockResolvedValue({ data: { itemId: 9, message: 'Creado.' } }) };
    const onCreated = vi.fn();
    const ref = createRef();
    renderWithProviders(<MasterDialog ref={ref} api={api} idField="itemId" fields={FIELDS} label="marca" feminine onCreated={onCreated} />);
    act(() => {
      ref.current.newItem({ name: 'Acme' });
    });
    expect(await screen.findByText('Nueva marca')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(9, { itemId: null, name: 'Acme' }));
    expect(api.save).toHaveBeenCalledWith({ itemId: null, name: 'Acme' }, expect.any(String));
  });
});

describe('StatusTabs', () => {
  it('acepta los estados de un workflow, y "Todas" suma los conteos', async () => {
    const onChange = vi.fn();
    const tabs = [
      { value: null, label: 'Todas' },
      { value: 'DRAFT', label: 'Borrador' }
    ];
    renderWithProviders(<StatusTabs value={null} onChange={onChange} counts={{ DRAFT: 2, SENT: 3 }} tabs={tabs} />);
    expect(screen.getByRole('tab', { name: /Todas/ })).toHaveTextContent('5');
    await userEvent.click(screen.getByRole('tab', { name: /Borrador/ }));
    expect(onChange).toHaveBeenCalledWith('DRAFT');
  });
});
