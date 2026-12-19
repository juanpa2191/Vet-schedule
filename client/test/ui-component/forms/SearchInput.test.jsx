import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchInput from 'ui-component/forms/SearchInput';
import { renderWithProviders } from '../../helpers/render';

describe('SearchInput', () => {
  it('avisa el texto recortado después de escribir, y la ✕ lo borra', async () => {
    const onSearch = vi.fn();
    renderWithProviders(<SearchInput onSearch={onSearch} label="Buscar" />);
    await userEvent.type(screen.getByLabelText('Buscar'), '  ana ');
    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith('ana'));
    expect(onSearch).not.toHaveBeenCalledWith('  a');
    await userEvent.click(screen.getByRole('button', { name: 'Borrar búsqueda' }));
    expect(onSearch).toHaveBeenLastCalledWith('');
  });
});
