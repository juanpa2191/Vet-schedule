# Desglose en tareas: estándares visuales de la plantilla y captura de decimales

**ADR:** [ADR-0024](../../0024-visualStandards.md) · **Aprobado por:** Juan, 2026-12-29 · **Clasificación:** bug (ficha 1) y cambio transversal del cliente (fichas 2 a 4). Sin cambios de BD, permisos ni endpoints.

**Origen:** `G:/Proyectos/template/fullstack-template`, commit `82ad618`. Se llama **PLANTILLA** en las fichas. Es de solo lectura: no se modifica.

**Números de decisiones.** Todo código o test que venga de PLANTILLA cambia sus citas: DEC-042 → DEC-050, DEC-043 → DEC-051, DEC-044 → DEC-052, DEC-045 → DEC-053, DEC-046 → DEC-054. En los archivos que ya existían aquí, las citas propias a DEC-042…DEC-049 (área clinical, UUID, alcance…) **no** se tocan.

**Tamaño.** Las fichas 2 y 3 pasan el límite de archivos: traen archivos ya escritos y probados, dependen unos de otros y no compilan por partes. El código nuevo es pequeño.

| # | Tarea | Depende de | Capa |
| --- | --- | --- | --- |
| 1 | Captura de decimales y fechas | — | Cliente |
| 2 | Componentes compartidos | 1 | Cliente |
| 3 | Listados: filtros por columna, tarjetas y semáforo | 2 | Cliente |
| 4 | Utilidades de filtros del servidor | 2 | Servidor |

Van en serie, en el mismo árbol de trabajo. No hacer commits. No detener los procesos de los puertos 3001 y 4001: son del usuario.

---

## Tarea 1 — Corregir la captura de decimales y traer las fechas a medio escribir

| | |
| --- | --- |
| **Objetivo** | `1500.50` se guarda como `1500.50` y `12.5` kg como `12.500`; una fecha a medio escribir no se borra ni se guarda |
| **Copiar de PLANTILLA** (idénticos aquí a la versión anterior; se reemplazan enteros) | `client/src/utils/decimalInput.js`, `client/src/utils/dateValue.js`, `client/src/ui-component/forms/{DecimalField,DateField,DateRangeField,DateTimeField}.jsx`, `client/test/utils/{decimalInput,dateValue}.test.js`. Nuevo: `client/src/hooks/useDateDraft.js` |
| **No tocar** | `MeasureField.jsx`, `MoneyField.jsx`, `PercentField.jsx`, `server/` |
| **Reglas** | [ADR-0024, decisión 4](../../0024-visualStandards.md) · [DEC-024](../../../decisiones/DEC-024-aritmetica-monetaria.md): nunca `Number` ni `parseFloat` |

**Pasos**

1. Primero, agregar a `client/test/utils/decimalInput.test.js` los casos de abajo y comprobar que fallan con el código actual.
2. Copiar los archivos.
3. En `parseDecimalInput` / `splitParts`, sobre lo copiado: sin coma y con **un solo** punto, el punto es decimal si la parte entera es `0` (`0.750`) o si `scale >= 3`. `1.234.567` (varios puntos) sigue siendo miles con cualquier `scale`. El comentario del archivo explica las tres reglas.

**Tests unitarios** (`client/test/utils/decimalInput.test.js`; con `scale` 2 salvo indicación)

`1500.50` → `1500.50` · `1500.5` → `1500.50` · `12.5` → `12.50` · `0.75` → `0.75` · `0.750` → `null` (tres decimales no caben en `scale` 2) · `1.500` → `1500.00` · `1.234.567` → `1234567.00` · `1.234,5` → `1234.50` · con `scale: 3`: `0.750` → `0.750`, `12.5` → `12.500`, `1.500` → `1.500`, `12,5` → `12.500`, `1.234,5` → `1234.500` · con `scale: 1`: `38.5` → `38.5` · con `scale: 0`: `1.500` → `1500`.

Y uno de componente (`client/test/ui-component/forms/`, en el archivo de `MeasureField` o `MoneyField` si existe, o uno nuevo): escribir `12.5` en `MeasureField scale={3}` deja `12.500` en el formulario; `1500.50` en `MoneyField` deja `1500.50`.

**Escenarios funcionales:** producto con precio `1500.50` → se lee `1500.50`; consulta con peso `12.5` y temperatura `38.5` → se leen 12,5 y 38,5.

---

## Tarea 2 — Traer los componentes compartidos

| | |
| --- | --- |
| **Objetivo** | Existen aquí los componentes de DEC-050 a DEC-054 y todo lo actual sigue funcionando |
| **Reglas** | [DEC-050](../../../decisiones/DEC-050-opciones-filtros-segun-datos.md) a [DEC-054](../../../decisiones/DEC-054-titulo-sin-migas.md) · [REUSE_CATALOG](../../../REUSE_CATALOG.md) (ya actualizado) |

**A. Copiar enteros de PLANTILLA** (aquí son idénticos a la versión anterior, o nuevos), cambiando solo los números de DEC:

- `client/src/hooks/`: `useListFilters`, `useServerList`, `useFilterOptions`, `useLazyDialog`, `useLogout`
- `client/src/layout/MainLayout/`: `Header/Header.jsx`, `Header/UserMenu.jsx`, `Sidebar/Sidebar.jsx`, `Sidebar/SidebarFooter.jsx`
- `client/src/themes/`: `overrides.js`; `palette.js`
- `client/src/ui-component/cards/MainCard.jsx`
- `client/src/ui-component/extended/`: `DataTable`, `FilterButton`, `FilterControl`, `FilterRow`, `FilterSheet`, `ExportButton`, `OfflineNotice`, `LastModifiedCell`, `TableActions`
- `client/src/ui-component/forms/`: `CheckboxField`, `SwitchField`, `EditableList`, `SearchSelect`, `IntervalField`, `WithCreateButton`
- `client/src/utils/signal.js`, `client/src/views/dev/components/ComponentsPage.jsx`
- `client/test/helpers/viewport.js`, `client/test/ui-component/extended/{DataTable,Dialogs,Filters}.test.jsx`, `client/test/ui-component/forms/CreateButton.test.jsx`, `client/test/utils/signal.test.js`

Borrar `client/src/ui-component/extended/FilterPopper.jsx` (lo reemplaza `FilterSheet`; solo lo usaba `FilterButton`).

**B. Fusionar a mano** (aquí tienen cambios propios que se conservan):

| Archivo | Se conserva | Se agrega |
| --- | --- | --- |
| `layout/MainLayout/index.jsx` | Todo lo de `mustChangePassword` y `ForcedPasswordChange` (sin `<Outlet />` mientras esté pendiente) y el `h1` oculto | `<OfflineNotice />` al inicio de `main`; comentario con DEC-054 |
| `extended/BaseDialog.jsx` | `closable`, la ✕ fuera del `DialogTitle`, `useId` | `savingText = 'Guardando…'`; `handleSubmit` con `event.stopPropagation()` antes de `onSubmit`, y `preventDefault()` si no hay `onSubmit` |
| `extended/StatusTabs.jsx` | La prop `labels` | Lo de PLANTILLA: `tabs`, `ariaLabel`, `count` propio, ancho completo o desplazable en el teléfono. Sin `tabs`, las tres de siempre con los nombres de `labels` |
| `utils/download.js` | `downloadBlob` y `blobErrorMessage` | `saveBlobResponse(response, fallbackName)`: saca el nombre de `content-disposition` como PLANTILLA y llama a `downloadBlob` |
| `extended/MasterDialog.jsx` | Todo (tipos de campo, `loadOptions`, `idField`, `fields`) | `newItem(initial = {})` mezcla `initial` sobre los valores vacíos; `onSaved` opcional; `onCreated(id, values)` opcional, solo al crear y si la respuesta trae `data[idField]` |
| `extended/MasterPage.jsx` | `idField`, `permissions`, `labelPlural`, `extraActions(row, reload)`, `rowLabel` por defecto, `loadOptions` en los filtros, los textos de vacío | `hideTitleOnMobile`; `filterFields` y `filters` a `DataTable`; `signal` opcional; columnas finales con `mobile` (estado: `badge` si alguna columna es `summary`, si no `summary`; última modificación: `footer`); `quiet(statusSignal)` por defecto cuando el estado ya está a la vista, `statusSignal` si no; `exportRequest` + `exportFileName` con permiso `<permissions>.export`; `filterOptionsRequest` con `hooks/useFilterOptions` |

En `MasterPage`, la función interna `useFilterOptions` (opciones con `loadOptions`) pasa a llamarse `useLoadedOptions` y su resultado entra al hook compartido `useFilterOptions`.

`forms/CreatableSelect.jsx` (nuevo, desde PLANTILLA) se adapta a los nombres de aquí: `catalog` es `{ api, idField, label, feminine, permissions, formFields }`; el permiso es `${permissions}.create`; `api.select({ includeId: id })`; `<MasterDialog ref api idField fields={formFields} label feminine onCreated>`.

`Dialogs.test.jsx` se adapta a `MasterDialog` de aquí: `idField="itemId"`, `fields`, valores vacíos con `itemId: null`, campo requerido con `required: true`. Se agrega un test de `CreatableSelect`: crea, elige lo creado y sin permiso no muestra el "+".

`ProfilePage.jsx` y `UserPage.jsx` **no** van en esta ficha.

**No tocar:** `server/`, `e2e/`, `engineering/` (salvo el reporte), las páginas de `views/` distintas de la de muestra.

**Tests:** los copiados, el de `CreatableSelect` y los actuales. Si un test actual falla porque ahora la descripción o un botón cambió de lugar por diseño, se ajusta el test y se dice en el reporte; nunca se quita una comprobación.

**Criterios de aceptación**

- [ ] Guardar un diálogo abierto desde otro no envía el de atrás
- [ ] Con contraseña temporal sigue apareciendo solo el cambio obligatorio
- [ ] `/dev/components` muestra el listado de ejemplo
- [ ] Ninguna cita a DEC-042…DEC-046 en lo copiado
- [ ] Lint, tests y build en verde

---

## Tarea 3 — Poner al día los listados

| | |
| --- | --- |
| **Objetivo** | Cada listado declara la columna de sus filtros, el papel de cada columna en el teléfono y su semáforo |
| **Copiar la forma de** | PLANTILLA `client/src/views/security/profiles/ProfilePage.jsx` y `users/UserPage.jsx`. Aquí estos dos son idénticos a la versión anterior: se copian enteros |
| **Reglas** | [ADR-0024, "Campos visibles en el teléfono"](../../0024-visualStandards.md) · [DEC-051](../../../decisiones/DEC-051-filtros-en-encabezado.md) · [DEC-053](../../../decisiones/DEC-053-campos-visibles-en-movil.md) |
| **No tocar** | Componentes compartidos, `server/`. Las columnas de escritorio, sus títulos y su orden no cambian |

Antes de copiar `UserPage.jsx`, comprobar que `getProfilesSelectAPI` existe en `client/src/api/requests/profilesApi.js` y que el listado de usuarios del servidor acepta `proId` como UUID (`users.validation.js` y `users.service.js`). Si no lo acepta, **parar y reportar**.

**En todas las páginas con `MainCard` y listado propio:** `hideTitleOnMobile`, y `filterFields` y `filters` también a `DataTable`. En las demás páginas con `MainCard` (agenda, sala de espera, WhatsApp, horarios, datos de la clínica, facturación, inicio): solo `hideTitleOnMobile`.

**Rango de fechas:** cada filtro `dateRange` con `key: 'date'` se cambia por dos `date`, `dateFrom` (`<Etiqueta> desde`, `short: 'Desde'`) y `dateTo` (`<Etiqueta> hasta`, `short: 'Hasta'`), en la columna de la tabla. Las funciones `fetch…` que ya convierten `dateFrom`/`dateTo` en `from`/`to` no cambian.

| Página (`client/src/views/…`) | `column` de cada filtro | `title` | `summary` | `caption` | Otros | `signal` |
| --- | --- | --- | --- | --- | --- | --- |
| `clinical/owners/OwnersPage` | search → name | name | consent | mobile | | sin `consent`: `quiet(yellow('Sin consentimiento'))`; si no, `statusSignal` |
| `clinical/pets/PetsPage` | search → name; speId → species | name | recordNumber (`renderMobile`: `#12`) | owner | | por defecto |
| `inventory/products/ProductsPage` | search → name; type → type; alert → alerts | name | stock | alerts (`renderMobile`: los chips, o `null` sin alertas) | | `quiet(red('Vencido'))`, `quiet(yellow('Stock bajo'))`, `quiet(yellow('Por vencer'))`, en ese orden; si no, `statusSignal` |
| `billing/sales/SalesPage` | search → buyerName; state → state; fechas → createdAt | buyerName | total | number | state: badge; createdAt: footer | OPEN: `yellow('Abierta')`; DISCARDED: `red('Descartada')`; si no, `green('Pagada')` |
| `billing/cashSessions/CashSessionsPage` | state → state; fechas → openedAt | cashierName | state | openedAt | | OPEN: `quiet(yellow('Abierto'))`; si no, `green('Cerrado')` |
| `clinical/reminders/RemindersPage` | state → state; type → type; channel → detail; fechas → scheduledAt | petName | state | scheduledAt | | FAILED: `quiet(red('Fallido'))`; PENDING: `quiet(yellow('Pendiente'))`; si no, `green(STATE_LABELS[row.state])` |
| `inventory/entries/EntriesPage` | search → supplier; state → state; fechas → date | supplier | date | invoiceNumber (`renderMobile`: `Factura X`, o `null` sin factura) | state: badge; createdAt: footer | VOIDED: `complete(red('Anulada'))`; si no, `green('Vigente')` |
| `inventory/movements/MovementsPage` | prdId → productName; type → type; fechas → createdAt | productName | quantity | createdAt | | ninguno |
| `platform/clinics/ClinicPage` | name → name; taxId → taxId; city → city | name | status | city | updatedAt: footer | inactiva: `quiet(yellow('Suspendida'))`; si no, `green('Activa')` |
| `admin/services/ServicesPage` | name → name; attention → attention | name | price | | | por defecto |
| `admin/vaccines/VaccinesPage` | name → name; speId → speId | name | boosterDays (`renderMobile`: `Refuerzo: 365 días` o `Sin refuerzo`) | speId | | por defecto |
| `admin/breeds/BreedsPage` | name → name; speId → speId | name | speId | | | por defecto |
| `admin/municipalities/MunicipalitiesPage` | name → name; department → department; code → code | name | department | | | por defecto |
| `admin/species/SpeciesPage` | name → name | name | (el estado, que agrega `MasterPage`) | | | por defecto |

Las funciones de `signal`, columnas y filtros son constantes del módulo (props estables).

**`e2e/tests/04-isolation.spec.js`, líneas 79 a 83:** en 1280 px ya no hay botón "Filtros". Se escribe en `page.getByRole('textbox', { name: 'Filtrar por Documento, nombre o móvil' })` y se espera el mismo mensaje de vacío. Buscar en `e2e/` cualquier otra interacción que dependa del panel, del `Cerrar sesión` duplicado o del menú de acciones.

**Tests unitarios:** un archivo nuevo `client/test/views/listCards.test.jsx` que, a 390 px y con la API simulada, compruebe: ventas (comprador, total y número a la vista; el estado solo como etiqueta amarilla en una abierta), productos (un vencido lleva el semáforo rojo para el lector de pantalla) y entradas (filtrar por fechas llama a la API con `from` y `to`, no con `dateFrom`). Ajustar los tests actuales de esas páginas que usaran el panel anterior.

**Criterios de aceptación**

- [ ] A 390 px, cada listado muestra solo los campos de la tabla de ADR-0024 y el resto en "Ver detalle"
- [ ] A 1440 px, las columnas son las de antes, con la fila de filtros debajo de los títulos
- [ ] Filtrar por texto, lista y fechas trae lo mismo que antes
- [ ] Lint, tests y build en verde

**Escenarios funcionales:** a 390 px abrir propietarios, productos y ventas; "Filtros" → escribir → cerrar sin filtrar no cambia nada; "Filtrar" sí. A 1440 px filtrar en el encabezado y limpiar.

---

## Tarea 4 — Traer las utilidades de filtros del servidor

| | |
| --- | --- |
| **Objetivo** | Un listado nuevo puede ofrecer opciones según los datos y filtrar por importe |
| **Archivos** | Nuevo `server/src/common/utils/facets.utils.js` (copiar). En `pagination.utils.js` agregar `amountRanges` y `amountFilter` con sus constantes; en `validation.utils.js` agregar `amountFilterRule`. Tests: copiar `server/test/common/utils/{facets,pagination}.utils.test.js` |
| **No tocar** | `idFilter`, `requiredId`, `saveId`, `isNewRecord` y demás funciones de UUID (ADR-0014): PLANTILLA las tiene con enteros y copiarlas rompería el proyecto. Ningún módulo ni endpoint |
| **Reglas** | [DEC-050](../../../decisiones/DEC-050-opciones-filtros-segun-datos.md) · [DEC-051](../../../decisiones/DEC-051-filtros-en-encabezado.md) · [DEC-024](../../../decisiones/DEC-024-aritmetica-monetaria.md) |

**Tests:** los copiados, más uno en `facets.utils.test.js` con ids UUID como valores. La suite completa del servidor, con los guardianes de fichas DEC y del catálogo de reutilizables, queda en verde.

---

## Tarea 5 — Correcciones de [qa-1](qa-1.md)

| | |
| --- | --- |
| **Objetivo** | Se puede limpiar los filtros en una tabla sin acciones y el nombre del propietario se lee en el teléfono |
| **Archivos** | `client/src/ui-component/extended/FilterRow.jsx`, `client/src/views/clinical/owners/OwnersPage.jsx`; tests `client/test/ui-component/extended/Filters.test.jsx` y `client/test/views/listCards.test.jsx` |
| **No tocar** | `consentSummary` (la usa la ficha del propietario), `DataTable`, los demás listados |

1. **`FilterRow`:** sin columna de acciones (`trailing` falso), el mismo botón "Limpiar filtros" va al final de la celda de la última columna, alineado a la derecha y después de los filtros que esa columna tenga. Con `trailing`, no cambia nada. Un solo botón en la tabla, sin duplicar su JSX.
2. **`OwnersPage`:** en la tarjeta, la columna `consent` usa `renderMobile` con el mismo `Chip` y un texto corto: "Autorizado" o "Sin autorización". El texto completo (`consentSummary`) sigue en la tabla y pasa a "Ver detalle" con una columna nueva `{ field: 'consentDetail', headerName: 'Autorización', desktop: false }`.

**Tests, escritos antes de corregir y vistos en rojo:** tabla a 1440 px sin `actions` y con un filtro puesto → un botón "Limpiar filtros" que llama a `clear`; con `actions` → también uno solo. Propietarios a 390 px → "Sin autorización" a la vista, "Sin consentimiento vigente" solo al abrir "Ver detalle".

**Sin cambio:** `0.750` en un campo de dinero se rechaza con aviso. Es lo que pide la Tarea 1 (dos decimales como máximo); el valor esperado del encargo de qa-1 estaba mal.

---

**Entrega de cada ficha:** `NN-implementacion.md` en esta carpeta ([`AGENT_ORCHESTRATION`](../../../AGENT_ORCHESTRATION.md), "Formato de los reportes"). **Si la ficha no alcanza:** parar y reportar qué falta.
