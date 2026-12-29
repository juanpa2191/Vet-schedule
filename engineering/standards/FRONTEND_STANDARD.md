# Estándar del frontend

React 19 + Vite, MUI 7 con el diseño de Dandelion Pro ([DEC-038](../decisiones/DEC-038-dandelion-base-visual.md)). Cómo se ve (colores, tipografía, formatos, estados, accesibilidad): [`DESIGN_SYSTEM`](DESIGN_SYSTEM.md). Inventario y comandos: [`STACK.md`](../STACK.md).

## Estado en esta plantilla

Ya existen, y son la referencia ([`REUSE_CATALOG`](../REUSE_CATALOG.md) tiene cada uno con su uso; [DEC-041](../decisiones/DEC-041-biblioteca-componentes.md)):

- **Página y listados:** `MainCard`, `SubCard`, `DataTable` (paginado y ordenado en el servidor, tarjetas bajo `md`, filas desplegables con `renderExpanded`), `TableActions` (por `tone`, menú ⋮ desde 3 acciones, `confirm`), `StatusChip`, `StatusTabs`, `LastModifiedCell`, filtros en el encabezado (`FilterRow`) y en el teléfono (`FilterButton` + `FilterSheet`), `SearchInput`, `ExportButton`.
- **Catálogos:** `MasterPage` + `MasterDialog` + `createMasterApi`, contraparte de `defineMaster` y `createMasterRouter` en el servidor (ADR-0006).
- **Formularios** (`ui-component/forms/`): `TextInput`, `NumberField`, `MoneyField`, `PercentField`, `SearchSelect`, `CheckboxField`, `SwitchField`, `RadioGroupField`, `DateField`, `DateTimeField`, `DateRangeField`, `IntervalField`, `CreatableSelect` y `WithCreateButton` (el "+" para crear lo que falta), `FormSection`, `EditableList`, `FileDropzone`; `BaseDialog`; `GenericFormSection` (campos en un arreglo, lo usan usuarios y perfiles).
- **Datos y estados** (`ui-component/display/`): `LabelValue`, `EmptyState`, `ErrorState`, `Spinner`, `StatCard`, `UserAvatar`, `AttachmentGallery`; `Loadable`/`Loader`; `PermissionsTree`.
- **Calendario y gráficos:** `EventCalendar`, `ChartCard`.
- **Hooks:** `useAuth`, `useCanDo`, `useServerList`, `useListFilters`, `useFilterOptions`, `useConfirm`, `useLazyDialog`, `useLogout`, `useAuthorizedFile` (archivos que solo se sirven con la sesión, ADR-0020), `usePolling` (refresco periódico que se detiene con la pestaña oculta, ADR-0023).
- Páginas de referencia: `views/security/profiles/ProfilePage.jsx` y `components/ProfileDialog.jsx`. Muestra de todos los componentes: `/dev/components` (solo con `npm run dev`).

En `MasterPage`, `navigation`, `header` y `renderCard` se agregan cuando un módulo los necesite. Se construyen cuando el primer módulo los necesite, como los describe este estándar: `SelectSocket`, `RouteDialog`, `SocketProvider`, `usePreview`. Mientras no existan, sus reglas aplican igual al código que las reemplace.

## Reglas

1. **El cliente no es frontera de seguridad.** Ocultar un botón es experiencia de uso; el servidor valida igual.
2. **Imports absolutos desde `src`** (`import MainCard from 'ui-component/cards/MainCard'`), nunca rutas relativas largas.
3. **HTTP solo por `api/requests/<módulo>Api.js`** sobre la instancia única `api/services/httpCliente.js` (`withCredentials: true`). Nada de `axios` directo en componentes: se saltaría la renovación de sesión y el manejo de 403, 409 y 503.
4. **Nunca enviar la identidad de la sesión** (`useBy`, `updatedBy`, `userId`, encabezados propios…) ([DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md)).
5. **Permisos en UI con `canDo`:** `const canDo = useCanDo()` y `canDo('security.users.create')`, con la ruta del permiso en el catálogo que llega por `get_catalog`. `useCanDo` resuelve el id y devuelve `false` si el catálogo no cargó o el id no existe (nunca `hasPermission(undefined)`). La sesión no baja `initializing` hasta que el catálogo cargó. Una página entera se protege en `MainRoutes.jsx` con `RequirePermission` y la ruta del permiso `view`.
6. **Ninguna constante del servidor duplicada en el cliente** (ids de permisos): el catálogo llega por `get_catalog`. Los estados de visibilidad se nombran con `STATUS` de `utils/constants.js`, nunca con el número.
7. **Todo `catch` avisa al usuario** con `showError(err.response?.data?.message || 'mensaje de respaldo')` de `services/ToastService.js`. Solo `console.error` deja al usuario sin respuesta. Nunca `console.error` de una petición con credenciales: el error de axios trae el body en claro.
8. **Formularios de creación y transiciones con `Idempotency-Key`:** clave nueva con `newIdempotencyKey()` al **abrir** el formulario, reutilizada en cada intento de ese formulario (también tras corregir un error); `null` al editar. Deshabilitar "Guardar" mientras se guarda es experiencia de uso; el control es la clave ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)).
9. **Reutilizar `ui-component/`** antes de crear un componente nuevo. Un componente que sirve a varias pantallas va a `ui-component/extended/`.
10. **Nada de cálculos de negocio** (montos, saldos, fechas derivadas) en el cliente. Los muestra, no los decide. Si el valor tiene que verse mientras se edita, se pide al servidor con un endpoint de vista previa de solo lectura que usa la misma función con que guarda (patrón `hooks/usePreview`).
11. **Importes como texto**: se capturan con `MoneyField` (el valor del formulario es el texto que recibe el servidor) y se muestran con `fMoneyText` sobre el texto, sin `Number` ni `parseFloat` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)).
12. **El import escribe el nombre del archivo con sus mayúsculas exactas** ([DEC-031](../decisiones/DEC-031-mayusculas-nombres-archivo.md)). Componentes, páginas y contextos en PascalCase; hooks, utilidades y API en camelCase.
13. **Props estables:** arreglos y objetos de configuración que se pasan a componentes con efectos (`columns`, `filterFields`, `formFields`) son constantes del módulo o `useMemo`. Un arreglo nuevo en cada render vuelve a pedir el listado sin fin.
14. **Sin scripts de terceros** en `index.html` que el proyecto no haya pedido.
15. **Móvil primero** ([DEC-040](../decisiones/DEC-040-movil-primero.md)): estilos base para el teléfono, ampliados con `breakpoints.up` y valores por breakpoint (`{ xs, md }`). Ver [`DESIGN_SYSTEM`](DESIGN_SYSTEM.md), "Móvil primero".
16. **PWA opcional** ([DEC-039](../decisiones/DEC-039-pwa-opcional.md)): se activa con `VITE_PWA=true` al hacer el build. Ninguna pantalla depende de que esté activa, y la API nunca se guarda en la caché del service worker.

## Pantallas de catálogos

No se escriben a mano: se declaran sobre `ui-component/extended/MasterPage` con su API de `createMasterApi` ([DEC-021](../decisiones/DEC-021-vista-maestro-cliente.md)). `MasterPage` ya incluye las piezas de abajo, pestañas por estado con conteo, la acción de activar/desactivar y el botón Filtros ([DEC-022](../decisiones/DEC-022-filtros-listados.md)). Por los conteos, después de cada escritura **recarga** la página actual en vez de actualizar la fila en memoria.

## Anatomía de una página de listado

Referencia: `views/security/profiles/ProfilePage.jsx`.

| Pieza | Componente |
| --- | --- |
| Contenedor | `ui-component/cards/MainCard` con los botones en `actions` y `hideTitleOnMobile` ([DEC-054](../decisiones/DEC-054-titulo-sin-migas.md)) |
| Filtros | En el encabezado de la tabla, uno por columna (`filterFields` y `filters` de `DataTable`); en el teléfono, `FilterButton` abre `FilterSheet` y se aplican con "Filtrar" ([DEC-051](../decisiones/DEC-051-filtros-en-encabezado.md)). Estado con `hooks/useListFilters`, opciones con `hooks/useFilterOptions`; filtra el servidor |
| Filtro de estado | `StatusTabs` con los conteos de `statusCounts` |
| Crear | Botón visible solo si `canCreate` |
| Tabla | `DataTable`, paginado y ordenado en el servidor (`page`, `rowsPerPage`, `sortField`, `sortOrder`); pasa a tarjetas por debajo de `md`, con el papel de cada columna en `mobile` y el semáforo en `signal` ([DEC-053](../decisiones/DEC-053-campos-visibles-en-movil.md)) |
| Estado de la fila | `StatusChip` |
| Autoría | `LastModifiedCell` con `updatedByName` y `updatedAt` ([DEC-014](../decisiones/DEC-014-autor-por-nombre.md)) |
| Acciones por fila | `actions` de `DataTable` (usa `TableActions`), cada una filtrada con `canDo`; eliminar lleva `confirm`. El color sale de `tone` (`edit`, `info`, `danger`, `neutral`, `success`), nunca de un hex fijo |
| Exportar | Botón Exportar de `MasterPage` (`exportRequest`), deshabilitado con el listado vacío o cargando ([DEC-027](../decisiones/DEC-027-reportes-listados.md)) |
| Tabla vacía | `emptyMessage` distinto con filtros, con filtro de estado y sin registros; `emptyAction` ofrece crear el primero |
| Diálogo | Montado una vez, controlado por `ref` |

Al cambiar un filtro o la pestaña, la página vuelve a 0. Al guardar o eliminar se recarga el listado, para que los conteos sigan exactos.

## Anatomía de un diálogo de edición

Referencia: `views/security/profiles/components/ProfileDialog.jsx`.

- `forwardRef` + `useImperativeHandle` que expone `new<X>()` y `edit<X>(item)`.
- `BaseDialog` con acciones Cancelar / Guardar. No se cierra con un clic fuera (perdería lo escrito); sí con Cancelar, la ✕ o Esc. `loading` es solo la carga inicial: al guardar, el formulario sigue visible y el botón dice "Guardando…" y queda deshabilitado. Formularios largos: `fullScreenOnMobile`.
- `react-hook-form` con `FormProvider` y `GenericFormSection` alimentado por un arreglo de campos. Formularios con varias partes: una sección por parte con `FormSection` (sobre `SubCard`).
- Campos de contraseña con `autoComplete="new-password"`: el navegador no debe rellenar la contraseña de quien está conectado en el formulario de otro usuario.
- Al guardar: `showSuccess(data.message)`, avisar a la página, cerrar.
- Colecciones de un agregado que se guardan con el padre: tabla + modal, o `EditableList` para filas cortas. En memoria; el servidor sincroniza por diferencia.

## Agregado con rutas propias

Un agregado que crece (con varias colecciones, cifras y actos) no usa el diálogo chico del catálogo: listado, detalle y formulario con rutas `<área>/<módulo>`, `/new`, `/:id` y `/:id/edit`, **hijas del listado**, abiertas en un modal grande sobre él (`RouteDialog`), así que recargar o compartir el enlace abre el mismo modal. Detalle y formulario son una sola vista con pestañas ([DEC-028](../decisiones/DEC-028-agregado-modal-ruta-pestanas.md)). El listado es `MasterPage` con `navigation` y `reloadKey`, y monta un `<Outlet context={{ refresh }} />`; el modal llama a `refresh` después de cada cambio. Cómo se ve: [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md).

## Rutas y menú

- Ruta protegida: hijo lazy (`Loadable(lazy(() => import(...)))`) en `routes/MainRoutes.jsx`, bajo `PrivateRoute` y `MainLayout`. Las públicas, en `AuthenticationRoutes.jsx` bajo `MinimalLayout`.
- El sidebar sale de `tbl_pages` vía `GET /app/get_menu`: una página nueva necesita su fila en `tbl_pages` y su permiso de página ([`CRUD_STANDARD`](CRUD_STANDARD.md), paso 2).
- No hay migas de pan ni título sobre la banda: cada vista muestra su título en su `MainCard` o `MasterPage`. `MainLayout` deja un `h1` solo para lectores de pantalla, con `handle.title`, que también da el título de la pestaña y el del header: siempre en el teléfono y al bajar desde `sm` ([DEC-054](../decisiones/DEC-054-titulo-sin-migas.md)).
- La base pública de la SPA (`BASE_URL` de Vite) puede venir sin barra final: se normaliza antes de armar redirecciones.

## Sesión y tiempo real

- `AuthContext` llama siempre a `verifyTokenAPI` al montar (la cookie de sesión es httpOnly: no se puede leer para decidir).
- `SocketProvider` reutiliza `refreshSession()` cuando el servidor rechaza el handshake por token vencido.
- La preferencia de tema (claro/oscuro) llega con la sesión y se aplica al iniciarla ([DEC-029](../decisiones/DEC-029-modo-oscuro.md)).

## Errores

Dos capas que no se mezclan: los errores de la API se muestran con `showError` en cada pantalla; `routes/ErrorBoundary.jsx` solo atrapa fallos de render y el 404 de rutas. Ver [`ERROR_HANDLING_STANDARD`](ERROR_HANDLING_STANDARD.md).

## Estilo y verificación

Prettier (comillas simples, sin comas finales, 2 espacios, `printWidth` 140, LF). `npm run lint` y `npm run build` antes de dar un cambio por terminado.
