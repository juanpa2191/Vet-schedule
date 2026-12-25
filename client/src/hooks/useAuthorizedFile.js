// Un archivo que la API sirve solo con la sesión (ADR-0020, decisión 10): no hay URL pública, así que
// se pide con axios (cookies, responseType blob) y se muestra con una URL `blob:`. La URL se revoca al
// cambiar el archivo o al desmontar. Con `enabled: false` no se pide (la galería lo enciende cuando la
// miniatura se ve en pantalla).
//
// `key` identifica el archivo (un id; null = ninguno) y `fetchFile(key)` devuelve la respuesta de la API
// (`{ data: Blob }`), por ejemplo `(attId) => getAttachmentFileAPI(attId)`. Un error queda en `error`
// (con responseType blob, su mensaje se lee con `blobErrorMessage`).
import { useEffect, useRef, useState } from 'react';

const IDLE = { key: null, url: null, loading: false, error: null };

export default function useAuthorizedFile(key, fetchFile, { enabled = true } = {}) {
  const [state, setState] = useState(IDLE);
  const fetchRef = useRef(fetchFile);

  useEffect(() => {
    fetchRef.current = fetchFile;
  }, [fetchFile]);

  useEffect(() => {
    if (key === null || key === undefined || !enabled) return undefined;
    let active = true;
    let url = null;
    setState({ key, url: null, loading: true, error: null });
    Promise.resolve()
      .then(() => fetchRef.current(key))
      .then(({ data }) => {
        if (!active) return;
        url = URL.createObjectURL(data);
        setState({ key, url, loading: false, error: null });
      })
      .catch((error) => {
        if (active) setState({ key, url: null, loading: false, error });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, enabled]);

  // Lo cargado de otro archivo (o de ninguno) no se muestra mientras llega el nuevo.
  if (state.key !== key || key === null || key === undefined) return { url: null, loading: Boolean(enabled && key != null), error: null };
  return { url: state.url, loading: state.loading, error: state.error };
}
