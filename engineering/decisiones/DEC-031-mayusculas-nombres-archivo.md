# DEC-031 — Nombres de archivo e imports con las mismas mayúsculas

**Tipo:** Obligatoria · Base · **ADR:** — (infraestructura)

## Contexto

Un archivo se llamaba `authContext.jsx` y sus 43 imports decían `AuthContext`. Windows no distingue mayúsculas y compilaba; el runner del CI y el servidor son Linux, y el build falló. Además, git con `core.ignorecase=true` (lo normal en Windows) no registra un renombrado que solo cambia mayúsculas.

## Decisión

- **Un import escribe el nombre de cada carpeta y archivo exactamente como está.**
- **Convención al crear un archivo:**
  - Cliente: componentes, páginas, diálogos y contextos en PascalCase (`ProfilePage.jsx`, `AuthContext.jsx`); hooks, utilidades, constantes y API en camelCase (`usePreview.js`, `profilesApi.js`); carpetas de vistas en camelCase.
  - Servidor: camelCase con el sufijo de su capa (`users.service.js`, `money.utils.js`).
- **Para cambiar solo las mayúsculas: `git mv` en dos pasos** (`git mv a.jsx tmp.jsx` y `git mv tmp.jsx A.jsx`). Antes del commit, `git status` debe mostrar `R  viejo -> Nuevo`.
- **Lo hace cumplir un test** (`importCase.guard.test.js`): compara cada import relativo y cada import absoluto desde `src` con el nombre real en disco, y que git registre cada archivo con las mayúsculas del disco. Falla también en Windows, sin esperar al build de Linux.

## Descartado

- **`eslint-plugin-import` con `no-unresolved`:** una dependencia y configuración de resolución para lo que resuelve un test sin dependencias.

## Qué implica

- Si el test falla, se corrige el nombre o el import. No se excluye el caso del test.
