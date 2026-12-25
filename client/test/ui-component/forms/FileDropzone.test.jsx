// FileDropzone (ADR-0020): un archivo a la vez, tipo y tamaño con los mensajes del servidor, y
// prepareFile antes de revisar el tamaño (una foto grande que se reduce sí entra).
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FileDropzone from 'ui-component/forms/FileDropzone';
import { renderWithProviders } from '../../helpers/render';

const sized = (name, type, bytes) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

describe('FileDropzone', () => {
  it('entrega el archivo elegido si el tipo y el tamaño sirven', async () => {
    const onFile = vi.fn();
    renderWithProviders(<FileDropzone onFile={onFile} />);
    const pdf = sized('examen.pdf', 'application/pdf', 2048);
    await userEvent.upload(screen.getByLabelText('Archivo'), pdf);
    expect(onFile).toHaveBeenCalledWith(pdf);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('rechaza otro tipo y un archivo de más de 10 MB con los mensajes del ADR', async () => {
    const onFile = vi.fn();
    renderWithProviders(<FileDropzone onFile={onFile} />);
    const input = screen.getByLabelText('Archivo');
    fireEvent.change(input, { target: { files: [sized('notas.txt', 'text/plain', 10)] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Solo se aceptan fotos (JPEG, PNG, WebP) o PDF.');
    fireEvent.change(input, { target: { files: [sized('grande.pdf', 'application/pdf', 10 * 1024 * 1024 + 1)] } });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('El archivo pesa más de 10 MB.'));
    expect(onFile).not.toHaveBeenCalled();
  });

  it('prepareFile transforma antes de medir; al soltar dos archivos pide uno a la vez', async () => {
    const onFile = vi.fn();
    const small = sized('foto.jpg', 'image/jpeg', 500_000);
    const prepareFile = vi.fn(async () => small);
    renderWithProviders(<FileDropzone onFile={onFile} prepareFile={prepareFile} />);
    const zone = screen.getByRole('button', { name: /Arrastra un archivo o elige uno/ });
    fireEvent.drop(zone, { dataTransfer: { files: [sized('foto.png', 'image/png', 12 * 1024 * 1024)] } });
    await waitFor(() => expect(onFile).toHaveBeenCalledWith(small));
    fireEvent.drop(zone, { dataTransfer: { files: [small, small] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sube un archivo a la vez.');
  });

  it('la zona se abre con el teclado y tiene su descripción', async () => {
    renderWithProviders(<FileDropzone onFile={vi.fn()} />);
    const zone = screen.getByRole('button', { name: /Arrastra un archivo o elige uno/ });
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    zone.focus();
    await userEvent.keyboard('{Enter}');
    expect(click).toHaveBeenCalled();
    expect(zone).toHaveAccessibleDescription('Fotos (JPEG, PNG, WebP) o PDF, hasta 10 MB.');
    click.mockRestore();
  });
});
