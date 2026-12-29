// Campos de filtro con las opciones de sus desplegables (DEC-050): los que tienen `facet: true` toman los
// valores que hay en los datos, con su conteo, y se vuelven a pedir con cada carga del listado y con cada
// cambio de los demás filtros. `request` y `fields` deben ser estables; sin `request`, los campos no cambian.
import { useEffect, useMemo, useState } from 'react';
import { apiErrorMessage, showError } from 'services/ToastService';

export default function useFilterOptions({ request, fields, params, loading }) {
  const [facets, setFacets] = useState({});
  const paramsKey = JSON.stringify(params);

  useEffect(() => {
    if (!request || loading) return undefined;
    let current = true;
    request(JSON.parse(paramsKey))
      .then(({ data }) => current && setFacets(data))
      .catch((err) => current && showError(apiErrorMessage(err, 'No se pudieron cargar las opciones de los filtros.')));
    return () => {
      current = false;
    };
  }, [request, paramsKey, loading]);

  return useMemo(
    () =>
      fields.map((field) =>
        field.facet
          ? {
              ...field,
              options: (facets[field.key] ?? []).map((o) => ({ value: o.value, label: `${o.label} (${o.count})`, name: o.label }))
            }
          : field
      ),
    [fields, facets]
  );
}
