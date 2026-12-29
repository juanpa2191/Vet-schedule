Ficha                 02 — Traer los componentes compartidos

Estado                COMPLETADA

Archivos              Todo bajo `client/`.

- Copiados de PLANTILLA con las citas de DEC renumeradas (042→050 … 046→054):
  - `src/hooks/`: `useListFilters`, `useServerList`, `useFilterOptions`, `useLazyDialog`, `useLogout`
  - `src/layout/MainLayout/`: `Header/Header.jsx`, `Header/UserMenu.jsx`, `Sidebar/Sidebar.jsx`, `Sidebar/SidebarFooter.jsx`
  - `src/themes/`: `overrides.js`, `palette.js`
  - `src/ui-component/cards/MainCard.jsx`
  - `src/ui-component/extended/`: `DataTable`, `FilterButton`, `FilterControl`, `FilterRow`, `FilterSheet`, `ExportButton`, `OfflineNotice`, `LastModifiedCell`, `TableActions`
  - `src/ui-component/forms/`: `CheckboxField`, `SwitchField`, `EditableList`, `SearchSelect`, `IntervalField`, `WithCreateButton`, `CreatableSelect` (adaptado)
  - `src/utils/signal.js`, `src/views/dev/components/ComponentsPage.jsx`
  - `test/helpers/viewport.js`, `test/ui-component/extended/{DataTable,Dialogs,Filters}.test.jsx`, `test/ui-component/forms/CreateButton.test.jsx`, `test/utils/signal.test.js`
- Fusionados a mano: `src/layout/MainLayout/index.jsx`, `src/ui-component/extended/{BaseDialog,StatusTabs,MasterDialog,MasterPage}.jsx`, `src/utils/download.js`
- Borrado: `src/ui-component/extended/FilterPopper.jsx`
- Nuevo: `test/ui-component/forms/CreatableSelect.test.jsx`

Tests unitarios       Los copiados; `Dialogs.test.jsx` adaptado a `MasterDialog` (`idField`, `fields`, `itemId: null`, `required: true`); `CreatableSelect.test.jsx` (crea con lo escrito y deja elegido lo creado; sin permiso no muestra el "+").

Verificación

- `cd client && npm run lint`: sin errores.
- `cd client && npm test`: 67 archivos, 239 tests en verde.
- `cd client && npm run build`: correcto.
- `cd server && npm test -- reuseCatalog decisionReferences`: 12 de 13. El único fallo es el esperado hasta la Tarea 4: `reuseCatalog` no encuentra `amountFilter`, `amountRanges`, `amountFilterRule`, `countBy`, `facetOptions`, `withoutFilters`.

Desvíos

- `CreatableSelect`: si falla la lectura de la opción creada, la etiqueta es el nombre tal como se escribió (sin `toUpperCase()`), porque el servidor de este proyecto no guarda los nombres en mayúsculas.
- `MasterPage`: `filterFields` usa por defecto una constante (`NO_FILTERS`) en lugar de `[]`, para que el efecto de `useLoadedOptions` no se repita en cada render.

Para la Tarea 3

- Ningún test actual falló. No hay pruebas de página que cubran los filtros que hoy quedan sin control.
- Hasta la Tarea 3, en escritorio las páginas con listado propio no tienen control de filtros. En el teléfono, abrir "Filtros" en una página con un filtro `dateRange` (ventas, turnos de caja, recordatorios, entradas, movimientos) lanzaría un error de render, porque `FilterControl` no tiene ese tipo. No entregar la Tarea 2 sola.

Componentes           Sin componentes propios: todos vienen de PLANTILLA o ya existían.

Diseño                No revisado en navegador (360, 390, 768, 1440 px, claro y oscuro, ni `/dev/components`): no hay navegador en esta ejecución. Cubierto solo por tests en jsdom (tarjetas a 390 px, tabla y filtros a 1440 px) y por el build.

Criterios de aceptación

- Guardar un diálogo abierto desde otro no envía el de atrás: cubierto por `Dialogs.test.jsx`.
- Contraseña temporal: en `MainLayout` se conservan `mustChangePassword` y `ForcedPasswordChange`; sin `<Outlet />` mientras esté pendiente.
- `/dev/components` muestra el listado de ejemplo: compila; no visto en navegador.
- Ninguna cita a DEC-042…DEC-046 en lo copiado: comprobado con búsqueda.
- Lint, tests y build en verde: sí.
