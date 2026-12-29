// Estado de un listado paginado y ordenado en el servidor (DEC-013): página, filas, orden, pestaña
// de estado y filtros. Al cambiar un filtro o la pestaña, vuelve a la página 0. `reload` recarga la
// página actual (después de cada escritura, para que los conteos sigan exactos).
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiErrorMessage, showError } from 'services/ToastService';

export default function useServerList(
  fetcher,
  { filters = {}, defaultSort = 'name', defaultOrder = 1, rowsPerPage: initialRows = 10 } = {}
) {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(initialRows);
  const [sort, setSort] = useState({ field: defaultSort, order: defaultOrder });
  const [staId, setStaId] = useState(null);
  const [data, setData] = useState({ results: [], total: 0, statusCounts: {} });
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const filtersKey = JSON.stringify(filters);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const { data: response } = await fetcher({
        ...JSON.parse(filtersKey),
        staId,
        first: page * rowsPerPage,
        rows: rowsPerPage,
        sortField: sort.field,
        sortOrder: sort.order
      });
      if (id === requestId.current) setData(response);
    } catch (err) {
      if (id === requestId.current) showError(apiErrorMessage(err, 'No se pudo cargar el listado.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [fetcher, filtersKey, staId, page, rowsPerPage, sort]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(0);
  }, [filtersKey, staId]);

  return {
    rows: data.results,
    total: data.total,
    statusCounts: data.statusCounts ?? {},
    // Respuesta completa: un listado puede traer datos propios (conteos por estado del workflow, totales).
    response: data,
    loading,
    page,
    rowsPerPage,
    sort,
    staId,
    reload: load,
    setPage,
    setRowsPerPage: (value) => {
      setRowsPerPage(value);
      setPage(0);
    },
    setSort,
    setStaId
  };
}
