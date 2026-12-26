// Refresco periódico sin tiempo real (ADR-0022, decisión 5; ADR-0023, decisión 9): llama `callback` cada
// `intervalMs` mientras la pestaña está a la vista. Al ocultarse la pestaña se detiene; al volver, llama
// una vez enseguida y retoma el intervalo. Se detiene al desmontar o con `enabled: false`.
//
// No hace la primera carga: la hace la pantalla en su propio efecto, que también vuelve a cargar cuando
// cambia un filtro. `callback` puede cambiar en cada render: siempre se llama la última versión.
import { useEffect, useRef } from 'react';

export default function usePolling(callback, intervalMs, { enabled = true } = {}) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    const start = () => {
      if (timer === null) timer = setInterval(() => callbackRef.current(), intervalMs);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stop();
      } else {
        callbackRef.current();
        start();
      }
    };
    if (document.visibilityState !== 'hidden') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, enabled]);
}
