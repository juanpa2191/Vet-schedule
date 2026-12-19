// Filtros de un listado (DEC-022): se aplican 300 ms después del último cambio; el texto viaja
// recortado y lo vacío no viaja.
import { useEffect, useMemo, useState } from 'react';

const clean = (values) =>
  Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== '' && value !== null && value !== undefined)
  );

export default function useListFilters(initial = {}) {
  const [values, setValues] = useState(initial);
  const [applied, setApplied] = useState(() => clean(initial));

  useEffect(() => {
    const timer = setTimeout(() => setApplied(clean(values)), 300);
    return () => clearTimeout(timer);
  }, [values]);

  const activeCount = useMemo(() => Object.keys(applied).length, [applied]);

  return {
    values,
    applied,
    activeCount,
    setValue: (key, value) => setValues((current) => ({ ...current, [key]: value })),
    clear: () => setValues({})
  };
}
