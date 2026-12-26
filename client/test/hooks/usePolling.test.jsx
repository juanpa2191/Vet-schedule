// usePolling (ADR-0023, decisión 9): llama cada intervalo con la pestaña a la vista, se detiene al
// ocultarla, al volver llama enseguida y retoma, y se detiene al desmontar o con enabled: false.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import usePolling from 'hooks/usePolling';

const setVisibility = (state) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('usePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('llama cada intervalo, sin la primera carga', () => {
    const callback = vi.fn();
    renderHook(() => usePolling(callback, 1000));
    expect(callback).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3000));
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('se detiene con la pestaña oculta y al volver llama enseguida y retoma', () => {
    const callback = vi.fn();
    renderHook(() => usePolling(callback, 1000));
    act(() => setVisibility('hidden'));
    act(() => vi.advanceTimersByTime(5000));
    expect(callback).not.toHaveBeenCalled();
    act(() => setVisibility('visible'));
    expect(callback).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('usa la última versión del callback y se detiene al desmontar', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = renderHook(({ fn }) => usePolling(fn, 1000), { initialProps: { fn: first } });
    rerender({ fn: second });
    act(() => vi.advanceTimersByTime(1000));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    unmount();
    act(() => vi.advanceTimersByTime(5000));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('con enabled: false no llama', () => {
    const callback = vi.fn();
    renderHook(() => usePolling(callback, 1000, { enabled: false }));
    act(() => vi.advanceTimersByTime(5000));
    act(() => setVisibility('visible'));
    expect(callback).not.toHaveBeenCalled();
  });
});
