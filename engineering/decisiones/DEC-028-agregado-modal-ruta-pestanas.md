# DEC-028 — Un agregado se ve y se edita en un modal con dirección propia, en una sola vista con pestañas

**Tipo:** Vigente · Base

## Contexto

Un agregado que crece (datos, colecciones, cifras y actos) no cabe en el diálogo chico de un catálogo. Las páginas completas obligan a salir del listado; un modal sin ruta pierde el registro al recargar y no se puede compartir. Separar detalle y formulario obliga a saltar entre vistas al guardar.

## Decisión

- **Rutas hijas del listado:** `<módulo>/new`, `/:id`, `/:id/edit`. El listado se monta una vez con un `<Outlet context={{ refresh }} />` y el detalle se abre encima en `RouteDialog` (`maxWidth="lg"`, `xl` con columna de resumen; pantalla completa por debajo de `md`). Cerrar navega al listado.
- **Una sola vista** para crear, ver y editar: `/:id/edit` abre en la pestaña de datos y `/:id` en la primera de consulta.
- **Pestaña de datos** editable; las colecciones que se guardan con el agregado, en su propia pestaña. **Un solo Guardar** (deshabilitado sin cambios) y "Descartar cambios", en la misma petición de siempre.
- **Actos con su propio diálogo** (transiciones, hijos con transacción propia) se guardan solos desde su pestaña; el Guardar de datos aparece solo en la pestaña de datos, que se marca con `•` si tiene cambios.
- **Al crear**, solo las pestañas del formulario; las demás se habilitan al guardar, sin salir del modal (`/new` → `/:id`).
- **Errores:** la pestaña con un campo inválido se marca con `*` y se salta a la primera; las pestañas del formulario están siempre montadas (ocultas con CSS) para validar todas.
- **Guardar no es un submit del modal:** un Enter en un buscador de otra pestaña no debe guardar el agregado.
- **Resumen al lado** en pantallas anchas (columna fija con las cifras clave del servidor, que se actualiza al guardar cada acto); en pantallas chicas, primera pestaña.
- El listado ofrece solo "Ver detalle". Sin permiso de editar, la pestaña de datos no aparece.
- `refresh` recarga el listado después de cada cambio; recargar el agregado tras un acto no pisa lo que se está editando.

## Descartado

- **Modal sin ruta:** se pierde al recargar y no hay enlace.
- **Modo de edición que se activa con un botón:** es otro cambio de vista.
- **Formulario por pasos:** exige decidir desde qué paso se puede guardar.

## Dónde

`client/src/ui-component/extended/RouteDialog.jsx` · `MasterPage.jsx` (`navigation`, `reloadKey`) · [`DESIGN_SYSTEM`](../standards/DESIGN_SYSTEM.md)
