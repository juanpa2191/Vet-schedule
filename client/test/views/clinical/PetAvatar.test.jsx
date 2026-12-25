// Foto de la mascota (ADR-0020, decisión 9): con photoAttId la pide a get_pet_photo y la muestra; sin
// foto, la inicial y ninguna petición.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../helpers/render';

const pets = vi.hoisted(() => ({ getPetPhotoAPI: vi.fn() }));
vi.mock('api/requests/petsApi', () => pets);

const { default: PetAvatar } = await import('views/clinical/pets/components/PetAvatar');

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:foto');
  URL.revokeObjectURL = vi.fn();
});

describe('PetAvatar', () => {
  it('sin foto muestra la inicial y no pide nada', () => {
    renderWithProviders(<PetAvatar petId="p-1" name="Lucas" />);
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(pets.getPetPhotoAPI).not.toHaveBeenCalled();
  });

  it('con photoAttId pide la foto de la mascota y la muestra', async () => {
    pets.getPetPhotoAPI.mockResolvedValue({ data: new Blob(['x'], { type: 'image/jpeg' }) });
    renderWithProviders(<PetAvatar petId="p-1" photoAttId="a-7" name="Lucas" />);
    await waitFor(() => expect(screen.getByRole('img', { name: 'Lucas' })).toHaveAttribute('src', 'blob:foto'));
    expect(pets.getPetPhotoAPI).toHaveBeenCalledWith('p-1');
  });
});
