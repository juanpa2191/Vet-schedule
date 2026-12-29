# DEC-052 — Los desplegables llevan "+" para crear lo que falta sin salir del formulario

**Tipo:** Obligatoria · 2026-12-29 · **ADR:** [0024](../adr/0024-visualStandards.md)

## Contexto

Si falta un valor en un catálogo, hay que salir del formulario, crearlo en su pantalla y volver a empezar. Una opción "Crear…" al final de la lista no resuelve: con doscientos registros nadie llega hasta ahí.

## Decisión

- **Un "+" a la derecha del desplegable**, siempre a la vista (`WithCreateButton`). Nunca una opción "Crear…" dentro de la lista.
- Abre **el mismo formulario** de la pantalla de ese dato, encima del actual. Lo escrito en el buscador llega como nombre.
- Al guardar, lo creado **queda elegido** (en uno múltiple, se suma) y lo que se llevaba escrito no se pierde.
- Solo lo ve quien tiene el permiso `create` de ese dato. El servidor lo vuelve a exigir.
- **Catálogos del patrón maestro:** `CreatableSelect` con la declaración del catálogo (`{ api, idField, label, feminine, permissions, formFields }`), la misma que usa su pantalla: se declara una sola vez.
- **Diálogos anidados:** `BaseDialog` corta la propagación del envío. En React, el envío de un diálogo hijo sube al formulario padre y lo guardaría también.
- `useLazyDialog` monta el formulario la primera vez que se abre: una lista con muchos "+" no carga uno por botón.

## No llevan "+"

- Listas fijas que definen reglas en el código (tipos, estados): un valor nuevo es una migración.
- Datos que recién creados no sirven en ese formulario (un perfil sin permisos).
- Los filtros de los listados.

## Dónde

`client/src/ui-component/forms/`: `WithCreateButton.jsx`, `CreatableSelect.jsx` · `client/src/hooks/useLazyDialog.js` · `client/src/ui-component/extended/`: `MasterDialog.jsx`, `BaseDialog.jsx`
