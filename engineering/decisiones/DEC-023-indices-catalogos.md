# DEC-023 — Índice (estado, nombre) en los catálogos; la búsqueda libre no usa índice

**Tipo:** Obligatoria · Base

## Contexto

Cada catálogo tenía el índice implícito de la FK de estado y el `UNIQUE` de la columna generada. Ninguno servía al selector (`WHERE sta_id = 1 ORDER BY nombre`), que ordenaba aparte (`filesort`), y alguno recorría la tabla entera.

## Decisión

- **Índice compuesto `idx_<tabla>_status_<campo>` sobre (`sta_id`, `<nombre>`)** en cada catálogo, en su migración de creación. El selector filtra y ordena desde el índice (`Using index` cuando pide solo id, nombre y estado).
- **Sin índice simple de `sta_id`:** la FK de estado usa el compuesto. MySQL quita solo el índice implícito al crear el compuesto (un `DROP INDEX` explícito falla con 1091).
- **La búsqueda libre no usa índice, a propósito:** `LIKE '%texto%'` no lo aprovecha, y en tablas de decenas de filas recorrer el índice es más barato que mantener un `FULLTEXT`.
- **El listado** (`WHERE sta_id <> 3 ORDER BY nombre`) ordena aparte por el rango sobre `sta_id`; con tope de 100 filas y tablas chicas, no justifica otro índice.
- Los planes (`EXPLAIN`) antes y después se registran en la ficha que crea o cambia un índice.

## Descartado

- **Índice solo por nombre:** no sirve al selector, que filtra por estado primero.
- **`FULLTEXT`:** no encuentra fragmentos dentro de palabras.
- **Buscar solo por prefijo:** cambia lo que encuentra el usuario sin ganancia real.

## Qué implica

- Si un catálogo crece a miles de filas, se revisan sus planes antes de agregar índices.
