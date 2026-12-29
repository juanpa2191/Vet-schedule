// Filtros de un listado (DEC-022, DEC-051): se aplican 300 ms después del último cambio; el texto viaja
// recortado y lo vacío no viaja. En el panel del teléfono se editan sin aplicar: `edit()` detiene la
// aplicación, `apply()` filtra con lo elegido y `cancel()` vuelve a lo que había. `draft` es lo escrito,
// aplicado o no: los desplegables que dependen entre sí (DEC-050) piden sus opciones con él.
import { useEffect, useMemo, useState } from 'react';

const clean = (values) =>
  Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );

export default function useListFilters(initial = {}) {
  const [values, setValues] = useState(initial);
  const [draft, setDraft] = useState(() => clean(initial));
  const [applied, setApplied] = useState(draft);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = clean(values);
      setDraft(next);
      if (!editing) setApplied(next);
    }, 300);
    return () => clearTimeout(timer);
  }, [values, editing]);

  const activeCount = useMemo(() => Object.keys(applied).length, [applied]);

  return {
    values,
    draft,
    applied,
    activeCount,
    setValue: (key, value) => setValues((current) => ({ ...current, [key]: value })),
    clear: () => setValues({}),
    edit: () => setEditing(true),
    apply: () => {
      setApplied(clean(values));
      setEditing(false);
    },
    cancel: () => {
      setValues(applied);
      setEditing(false);
    }
  };
}
