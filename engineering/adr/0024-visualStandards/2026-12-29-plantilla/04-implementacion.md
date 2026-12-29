# Reporte de implementación

```text
Ficha                 04 — Traer las utilidades de filtros del servidor
Estado                COMPLETADA
Archivos              server/src/common/utils/facets.utils.js (nuevo, copia de PLANTILLA)
                      server/src/common/utils/pagination.utils.js (amountRanges, amountFilter y sus constantes)
                      server/src/common/utils/validation.utils.js (amountFilterRule)
                      server/test/common/utils/facets.utils.test.js (nuevo)
                      server/test/common/utils/pagination.utils.test.js (nuevo)
Tests unitarios       facets: countBy sin nulos, withoutFilters, facetOptions (orden, elegido en 0, ids UUID).
                      pagination: importes que empiezan por el texto (15 casos), sin dígitos no filtra, OR de rangos.
Verificación          server: npm run lint (0 errores, 5 avisos de complejidad en archivos no tocados) y
                      npm test: 71 suites, 627 tests en verde, guardianes incluidos.
                      appointments.waitingRoom.test.js pasó en esta corrida.
Desvíos               ninguno. Las citas DEC-042 y DEC-043 de lo copiado pasan a DEC-050 y DEC-051.
                      El catálogo de reutilizables ya tenía las filas; no se modificó.
Componentes           no aplica (no tocó el cliente)
Diseño                no aplica
```
