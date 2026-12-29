// Diálogo que se monta la primera vez que se abre (interfaz newItem(initial) y editItem(row) de MasterDialog). Un
// formulario con muchas líneas tiene varios botones "+" por línea: sin esto, cada uno cargaría su formulario.
import { useCallback, useEffect, useRef, useState } from 'react';

export default function useLazyDialog() {
  const ref = useRef(null);
  const first = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (mounted) ref.current?.[first.current.method](first.current.value);
  }, [mounted]);

  const open = useCallback((method, value) => {
    if (ref.current) {
      ref.current[method](value);
      return;
    }
    first.current = { method, value };
    setMounted(true);
  }, []);
  const openNew = useCallback((initial = {}) => open('newItem', initial), [open]);
  const openEdit = useCallback((row) => open('editItem', row), [open]);

  return { ref, mounted, openNew, openEdit };
}
