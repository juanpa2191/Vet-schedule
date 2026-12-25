// resizeImage (ADR-0020, decisión 5): la foto sale en JPEG con el lado mayor reducido; un PDF pasa sin
// tocar y, si el navegador no lee la imagen, vuelve el archivo original. jsdom no tiene canvas ni
// createImageBitmap: se simulan.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resizeImage } from 'utils/resizeImage';

let canvas;
let context;
const createElement = document.createElement.bind(document);

beforeEach(() => {
  context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
  canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((callback, type) => callback(new Blob(['jpeg'], { type })))
  };
  vi.spyOn(document, 'createElement').mockImplementation((tag) => (tag === 'canvas' ? canvas : createElement(tag)));
  globalThis.createImageBitmap = vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() }));
});

afterEach(() => {
  vi.restoreAllMocks();
  delete globalThis.createImageBitmap;
});

const photo = (name = 'IMG_0001.HEIC.png', type = 'image/png') => new File(['x'.repeat(50)], name, { type });

describe('resizeImage', () => {
  it('reduce el lado mayor a 2.048 px y devuelve un JPEG con el nombre en .jpg', async () => {
    const result = await resizeImage(photo());
    expect(canvas.width).toBe(2048);
    expect(canvas.height).toBe(1536);
    expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85);
    expect(result).toBeInstanceOf(File);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('IMG_0001.HEIC.jpg');
    // Fondo blanco antes de dibujar (un PNG transparente no queda negro).
    expect(context.fillRect).toHaveBeenCalledBefore(context.drawImage);
  });

  it('respeta maxSide y quality, y no agranda una imagen chica', async () => {
    await resizeImage(photo(), { maxSide: 800, quality: 0.7 });
    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
    expect(canvas.toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/jpeg', 0.7);

    globalThis.createImageBitmap.mockResolvedValueOnce({ width: 300, height: 200, close: vi.fn() });
    await resizeImage(photo());
    expect(canvas.width).toBe(300);
    expect(canvas.height).toBe(200);
  });

  it('un PDF pasa sin tocar', async () => {
    const pdf = new File(['%PDF-1.4'], 'examen.pdf', { type: 'application/pdf' });
    expect(await resizeImage(pdf)).toBe(pdf);
    expect(globalThis.createImageBitmap).not.toHaveBeenCalled();
  });

  it('si el navegador no puede leer la imagen devuelve el archivo original', async () => {
    globalThis.createImageBitmap.mockRejectedValueOnce(new Error('formato no soportado'));
    const original = photo('foto.heic', 'image/heic');
    expect(await resizeImage(original)).toBe(original);

    canvas.toBlob.mockImplementationOnce((callback) => callback(null));
    const other = photo();
    expect(await resizeImage(other)).toBe(other);
  });
});
