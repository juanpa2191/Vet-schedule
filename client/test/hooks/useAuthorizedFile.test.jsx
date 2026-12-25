// useAuthorizedFile (ADR-0020, decisión 10): pide el archivo con la función de la API, lo muestra con una
// URL blob: y la revoca al cambiar de archivo o al desmontar; con `enabled: false` no pide nada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useAuthorizedFile from 'hooks/useAuthorizedFile';

let created;

beforeEach(() => {
  created = 0;
  URL.createObjectURL = vi.fn(() => `blob:url-${++created}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => vi.restoreAllMocks());

const blobResponse = () => Promise.resolve({ data: new Blob(['x'], { type: 'image/png' }) });

describe('useAuthorizedFile', () => {
  it('pide el archivo por su clave y devuelve la URL blob', async () => {
    const fetchFile = vi.fn(blobResponse);
    const { result } = renderHook(() => useAuthorizedFile('att-1', fetchFile));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.url).toBe('blob:url-1'));
    expect(fetchFile).toHaveBeenCalledWith('att-1');
    expect(result.current.loading).toBe(false);
  });

  it('revoca la URL al cambiar de archivo y al desmontar', async () => {
    const fetchFile = vi.fn(blobResponse);
    const { result, rerender, unmount } = renderHook(({ key }) => useAuthorizedFile(key, fetchFile), { initialProps: { key: 'att-1' } });
    await waitFor(() => expect(result.current.url).toBe('blob:url-1'));
    rerender({ key: 'att-2' });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:url-1');
    await waitFor(() => expect(result.current.url).toBe('blob:url-2'));
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:url-2');
  });

  it('sin clave o con enabled en false no pide nada; al encenderse sí', async () => {
    const fetchFile = vi.fn(blobResponse);
    const { result, rerender } = renderHook(({ key, enabled }) => useAuthorizedFile(key, fetchFile, { enabled }), {
      initialProps: { key: null, enabled: true }
    });
    expect(result.current).toEqual({ url: null, loading: false, error: null });
    rerender({ key: 'att-1', enabled: false });
    expect(fetchFile).not.toHaveBeenCalled();
    rerender({ key: 'att-1', enabled: true });
    await waitFor(() => expect(result.current.url).toBe('blob:url-1'));
  });

  it('un error queda en error, sin URL', async () => {
    const failure = Object.assign(new Error('404'), { response: { status: 404 } });
    const { result } = renderHook(() => useAuthorizedFile('att-1', () => Promise.reject(failure)));
    await waitFor(() => expect(result.current.error).toBe(failure));
    expect(result.current.url).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
