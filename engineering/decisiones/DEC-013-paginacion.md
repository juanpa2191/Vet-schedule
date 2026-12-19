# DEC-013 — Paginación con helper único y tope de 100 filas

**Tipo:** Obligatoria · Base · **ADR:** —

## Contexto

Cada listado calculaba `skip`/`take` a su manera; uno aceptaba `paginate: false` y devolvía la tabla completa; otro devolvía un arreglo suelto sin total.

## Decisión

- **Un solo helper:** `paginate(model, queryArgs, pagination)` en `common/utils/pagination.utils.js`.
- **Dos entradas:** `{ first, rows }` (tablas con paginador) o `{ page, limit }` (página desde 1).
- **Tope fijo** entre 1 y `MAX_ROWS` (100). Ningún parámetro del cliente lo quita.
- **Respuesta:** `{ results, total, page, limit, totalPages }`.
- **Orden** desde una lista blanca del service (`<X>_SORT_FIELDS`), con un default.

## Descartado

- **`data` en lugar de `results`:** con axios quedaría `response.data.data`.
- **Paginar dentro de una transacción:** los listados son lectura; si hiciera falta, se pasa `tx.tbl_x` como `model`.

## Qué implica

- Todo listado nuevo usa `paginate`. Excepciones acotadas: el selector de un catálogo ([DEC-018](DEC-018-selector-catalogos.md)) y el reporte ([DEC-027](DEC-027-reportes-listados.md)).

## Dónde

`common/utils/pagination.utils.js`
