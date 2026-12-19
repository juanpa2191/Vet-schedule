# DEC-033 — Resumen con gráficos en cada ejecución del CI

**Tipo:** Vigente · Base · **ADR:** — (infraestructura)

## Decisión

- Cada job publica un **resumen en la página de la ejecución** (`$GITHUB_STEP_SUMMARY`) con `.github/scripts/ci-summary.mjs`, Node puro sin dependencias.
- **Servidor:** lint (archivos, errores, advertencias, pie por regla) y tests (pie de pasaron, fallaron y omitidos; totales y duración; hasta 20 tests fallidos; las 5 suites más lentas).
- **Cliente:** lint igual; build con archivos JS y CSS, tamaño, tamaño comprimido y los 8 más grandes.
- **Fuentes:** el JSON que ya escriben Jest (`--json --outputFile`) y ESLint (`-f json -o`) en `$RUNNER_TEMP`, y `client/dist/assets`.
- **El lint corre una sola vez, en JSON.** Si falla, se repite con `--quiet` en formato legible para el log.
- **El paso Resumen corre aunque un paso anterior falle** (`if: ${{ !cancelled() }}`); si falta un reporte, lo dice.
- **Gráficos Mermaid** (`pie`) con colores fijos, legibles en tema claro y oscuro de GitHub; los números también en tablas.
- **Lint por tipo, en español**: catálogo `RULES` del script con nombre y explicación de cada regla, desplegable por regla con cómo se corrige y los archivos con sus líneas (enlazadas al commit). En complejidad cognitiva, cuánto mide cada función. Topes por regla y archivo para no pasar 1 MiB.

## Descartado

- **Servicios externos (SonarCloud, Codecov):** para esto alcanza con Jest y ESLint; SonarCloud con repositorio privado tiene costo.
- **Correr el lint dos veces siempre:** duplica el tiempo.

## Pendiente típico

- Diferencia contra la rama base y cobertura.
