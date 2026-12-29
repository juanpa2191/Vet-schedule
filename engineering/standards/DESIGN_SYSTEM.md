# Sistema de diseño

Cómo se ve y se comporta la interfaz. Vale para toda pantalla nueva. El *cómo se programa* (anatomía de página y diálogo, permisos, errores) está en [`FRONTEND_STANDARD`](FRONTEND_STANDARD.md); este documento no lo repite.

**Base:** diseño de **Dandelion Pro** (paleta Mint, layout "left-sidebar") migrado a MUI 7 ([DEC-038](../decisiones/DEC-038-dandelion-base-visual.md)). El paquete original queda como referencia visual fuera del proyecto; no se copia su código.

**Carácter del producto** (ajustar al adoptar): herramienta interna de gestión, usada a diario. Prioridades, en orden: **exactitud** (importes y estados se leen sin ambigüedad), **densidad legible** (mucha información por pantalla sin apretarla), **accesibilidad** (WCAG 2.1 AA) y **consistencia** (una misma cosa se ve igual en todas partes). Sin animaciones decorativas ni ilustraciones. El único degradado es la banda de marca de Dandelion (detrás del header y del inicio de la página, y en el header al bajar); dentro de las tarjetas, superficies lisas.

## Tokens

Todos salen del tema (`client/src/themes/`, `client/src/config.js`). **Nunca un hex en un componente**: se usa la clave de la paleta (`'secondary.dark'`, `'divider'`, `'grey.100'`).

### Color (paleta Mint de Dandelion, `client/src/themes/palette.js`)

| Rol | Clave del tema | Claro | Oscuro | Uso |
| --- | --- | --- | --- | --- |
| Primario | `primary.main` / `.light` / `.dark` | `#0277BD` / `#E1F5FE` / `#01579B` | `#4FC3F7` / `#0B2A3A` / `#B3E5FC` | Botones (también **Guardar**), enlaces, foco, pestaña activa, ítem activo del menú |
| Secundario | `secondary.main` / `.light` / `.dark` | `#00838F` / `#E0F7FA` / `#006064` | `#4DD0E1` / … | Títulos de grupo del menú y del árbol de permisos |
| Marca | `brand.start` / `.end` / `.contrastText` | `#0277BD` → `#00838F`, texto blanco | `#015A85` → `#006E7C` | Banda de color y header al bajar (`themes/brandGradient.js`). Solo ahí |
| Éxito | `success.main` | `#2E7D32` | `#66BB6A` | Estado activo |
| Advertencia | `warning.main` | `#B45309` | `#FFA726` | Estado inactivo, pendientes |
| Error | `error.main` / `.dark` | `#D32F2F` / `#C62828` | `#FF7B72` | Errores, eliminar |
| Fondo | `background.default` / `.paper` | `#FAFAFA` / `#FFFFFF` | `#303030` / `#292929` | Página / tarjetas (como Dandelion) |
| Texto | `text.primary` / `.secondary` | 87 % / 60 % de negro | blanco / 70 % | |

Contrastes medidos para texto (WCAG AA, 4,5:1): primario 4,8; secundario 4,5; éxito 5,1; advertencia 5,0; error 5,0 en claro; blanco sobre la banda 4,8 → 4,5. En oscuro, todos ≥ 5,7. Los ajustes respecto de los colores originales de Dandelion están en DEC-038.

**Transparencias** con los canales del tema activo: `rgba(${theme.vars.palette.primary.mainChannel} / 0.16)` o `color-mix(in srgb, ${theme.vars.palette.background.paper} 90%, transparent)`. Nunca `alpha(theme.palette…)`: con variables CSS, `theme.palette` es siempre la clara.

Un estado de negocio nuevo que necesite color propio se agrega como clave de la paleta (con `main`, `contrastText`, `200`, `dark`) en los dos modos, no en el componente.

**Modo oscuro** ([DEC-029](../decisiones/DEC-029-modo-oscuro.md)): el oscuro (`colorSchemes.dark`, `themes/palette.js`) usa **las mismas claves con el sentido invertido**: `.light` es un fondo teñido oscuro y `.dark` el acento claro que va encima; `grey.50` y `grey.100` son superficies y `grey.900`, texto. Un componente que usa claves de la paleta funciona en los dos sin cambios; uno con hex, `white` o `common.white` sobre un `.dark` se rompe en el oscuro. Para invertir un par (hover), se intercambian las claves. Un color que se lee fuera del CSS (gráficos, contraste calculado) se toma de `useSchemePalette`, porque `theme.palette` es siempre la clara.

**Gráficos** (`react-apexcharts`): colores por clave de la paleta del tema activo (`useSchemePalette`), nunca hex; tooltip con `theme: palette.mode`. Una sola serie en un solo color (`primary.800`), con el nombre en cada barra. Varias series llevan leyenda y colores validados contra el fondo (contraste ≥ 3:1 y separables con daltonismo), en este orden: `primary.800`, `orange.dark`, `success.dark`, `secondary.main`, `primary.200`, `grey.600`. El resto de una parte del total va en `primary.200`. El morado no va junto al azul (con deuteranopía se confunden). El texto sobre una barra de color va en `grey.900` o en el `.800` de esa barra, nunca `.dark` sobre `.light`. Un estado en las marcas se distingue por la forma (hueca o rellena), no por la opacidad. Cada gráfico tiene al lado su vista en texto (lista o tabla) o una descripción accesible, y cada cifra o segmento abre su detalle con las filas de las que sale.

### Tipografía

Open Sans, como Dandelion (`config.js`, cargada localmente con `@fontsource`). Escala más compacta que la de MUI: el texto de cuerpo es **14 px**, no 16. Es correcto para una herramienta de trabajo densa; no se baja de ahí.

| Variante | Tamaño / peso | Uso |
| --- | --- | --- |
| `h2` | 24 / 700 | Cifra principal de un indicador |
| `h3` | 20 / 600 | Título de diálogo, título de página de detalle, importe principal de una tarjeta |
| `h4` | 16 / 600 | Título de sección importante |
| `h5` | 14 / 500 | Título de `SubCard` |
| `body1` / `body2` | 14 / 400 | Texto general, celdas |
| `subtitle1` | 14 / 500 | Etiqueta destacada, título de tarjeta en móvil |
| `caption` | 12 / 400 | Etiquetas de dato, fechas de autoría. Mínimo permitido |

**Cifras:** importes y cantidades alineados a la derecha en tablas, con `fontVariantNumeric: 'tabular-nums'`.

### Espaciado, forma y elevación

- Unidad de MUI: **8 px** (`spacing(1)`). Entre campos de formulario: 16 px (`spacing={2}`). Entre secciones: 16 px. Entre tarjetas de página: `gridSpacing`.
- Radio de borde: **8 px** (`config.borderRadius`) en tarjetas y campos.
- Elevación: plana. Las tarjetas se separan con borde (`divider`), no con sombra.
- Densidad: tablas con `size="small"`. Áreas táctiles de al menos **44 × 44 px** en teléfono.

### Formatos (configurar el locale al adoptar; referencia: es-CO)

| Dato | Formato | Función |
| --- | --- | --- |
| Importe | `$ 1.234.567,50` (punto de miles, coma decimal, siempre dos decimales) | `fMoneyText` (sobre el texto del servidor, sin `Number`) |
| Porcentaje | `12,5 %` | `fPercentText` |
| Fecha | `30 sep 2026` | `fDate`; una fecha sin hora (`AAAA-MM-DD`), con `fDateOnly` (sin desfase de zona) |
| Fecha y hora | `30 sep 2026 16:28` (hora local del navegador; el servidor entrega UTC) | `fDateTime` |
| Plazo | `6 meses`, `180 días`: siempre con su unidad | `fTerm` |

Al **capturar** un importe: `MoneyField` (se escribe con el formato local; el valor del formulario es el texto que recibe el servidor). Una fecha: `DateField` (calendario en español). Un importe que admite valor o porcentaje: el campo ofrece las dos entradas y el servidor guarda una sola forma.

## Móvil primero

Toda pantalla se diseña y se construye **primero para el teléfono** y después se amplía ([DEC-040](../decisiones/DEC-040-movil-primero.md)).

| Paso | Ancho | Qué se decide |
| --- | --- | --- |
| 1. Teléfono | 360 a 390 px (`xs`) | Qué ve el usuario, en qué orden, cuál es la acción principal. Listado en tarjetas, formulario en una columna, diálogo largo a pantalla completa |
| 2. Tableta | 900 px (`md`) | Qué se agrupa en dos columnas; desde aquí el listado pasa a tabla |
| 3. Escritorio | 1200 px (`lg`) | Sidebar fijo, columnas extra de la tabla, formularios en varias columnas |

- **Estilos base = teléfono**, ampliados hacia arriba: `sx={{ flexDirection: { xs: 'column', md: 'row' } }}`, `<Grid size={{ xs: 12, md: 6 }}>`, `theme.breakpoints.up('md')`. No se escribe primero el escritorio para corregirlo con `breakpoints.down(...)`.
- `useMediaQuery` solo para cambiar **qué componente** se muestra (tabla ↔ tarjetas, diálogo a pantalla completa), no para estilos.
- **Mínimos del teléfono:** sin scroll horizontal de página; áreas táctiles de 44 × 44 px o más; la acción principal visible sin desplazarse; texto de 14 px o más; diálogos largos con `BaseDialog fullScreenOnMobile`.
- **Nada cortado:** ni botones, ni flechas, ni pestañas. La paginación en el teléfono no muestra "Filas por página".
- **Los 44 px los pone el tema** con `@media (pointer: coarse)` (`themes/overrides.js`): los `Button` medianos y las filas de `ListItemButton` crecen a 44 px visibles; `IconButton`, `Fab`, `ToggleButton`, `Checkbox`, `Radio` y los `Button` pequeños ganan una zona táctil invisible de 44 × 44 sin mover el diseño. Con mouse no cambia nada. No se repite pantalla por pantalla. Nada depende de pasar el mouse por encima (un `Tooltip` acompaña, no explica).
- **Qué se ve en el teléfono se pregunta** antes de construir un listado, y la franja izquierda de la tarjeta es un semáforo ([DEC-053](../decisiones/DEC-053-campos-visibles-en-movil.md)).
- **Listados en tarjetas** bajo `md`: cada columna declara su papel con `mobile` (`title`, `summary`, `caption`, `badge`, `footer`, `hidden`). El título es lo que identifica el registro, no el código; el menú ⋮ va arriba a la derecha; lo demás sale en "Ver detalle"; un dato vacío no ocupa lugar.
- **Sin repetir el título:** no hay título ni migas de pan sobre la banda; en el teléfono va en el header y el panel lo omite con `hideTitleOnMobile` ([DEC-054](../decisiones/DEC-054-titulo-sin-migas.md)).
- Las acciones de la cabecera reparten el ancho; los filtros suben en un panel desde abajo y se aplican con "Filtrar" ([DEC-051](../decisiones/DEC-051-filtros-en-encabezado.md)).
- **Se verifica con toques reales**, no solo capturas, a 360 y 390 px; después, a 768 y 1440 px.

## Componentes y cuándo usar cada uno

| Necesidad | Componente | Regla |
| --- | --- | --- |
| Contenedor de página | `MainCard` | Uno por página. Botones en `actions`; `hideTitleOnMobile` si el título es el del header |
| Sección de un formulario | `FormSection` (sobre `SubCard`) | Título corto en sustantivo. Un formulario con más de ~8 campos o con colecciones se divide en secciones |
| Grupo dentro de un detalle | `SubCard` | Título corto en sustantivo |
| Listado | `DataTable` | Paginado y ordenado en el servidor. Tarjetas por debajo de `md`, con el papel de cada columna en `mobile` y el semáforo en `signal` |
| Filtrar un listado | `filterFields` y `filters` de `DataTable` + `FilterButton` | En el encabezado de la tabla; en el teléfono, panel desde abajo ([DEC-051](../decisiones/DEC-051-filtros-en-encabezado.md)) |
| Estado de un registro | `StatusChip` | Siempre con texto, nunca solo color |
| Acción por fila | `ActionButton` / `TableActions` | Color por `tone`. Hasta 2 acciones, botones visibles; desde 3, y siempre en el teléfono, menú ⋮ |
| Crear o editar | `BaseDialog` (+ `MasterDialog` en catálogos) | Un agregado que crece usa `RouteDialog` |
| Elegir una opción de una lista | `SearchSelect` (catálogos: `SelectSocket`); 2–5 opciones visibles: `RadioGroupField` | Siempre con buscador; filtra sin distinguir tildes ni mayúsculas. Una lista grande busca en el servidor |
| Crear lo que falta en una lista | `CreatableSelect` (catálogos) o `WithCreateButton` | Un "+" a la derecha del campo, solo con permiso; nunca una opción "Crear…" dentro de la lista ([DEC-052](../decisiones/DEC-052-crear-desde-desplegable.md)) |
| Cada cuánto se repite algo | `IntervalField` | Plazos comunes y "Otro" en meses |
| Fecha o importe | `DateField`, `DateTimeField` / `MoneyField`, `PercentField` | Ver "Formatos" |
| Sí/no dentro de un formulario | `CheckboxField` (marcar, aceptar) / `SwitchField` (activar una opción) | La etiqueta dice qué se marca o activa |
| Dato de solo lectura en un detalle | `LabelValue` | Vacío → "—"; importes alineados a la derecha |
| Estado vacío, error de carga, primera carga | `EmptyState`, `ErrorState`, `Spinner` | Ver "Estados de una pantalla" |
| Indicador del inicio | `StatCard` | Cifra ya formateada; la variación siempre con texto |
| Agenda, citas, vencimientos | `EventCalendar` | En el teléfono abre en agenda (lista). Colores por clave de paleta |
| Gráfico | `ChartCard` (`line` evolución, `bar` comparar, `donut` partes de un total con pocas categorías) | Sin datos explica por qué |
| Persona | `UserAvatar` | Iniciales, color fijo por nombre; con `src`, la foto (la de la mascota, ADR-0020) |
| Subir un archivo | `FileDropzone` (+ `resizeImage` para fotos) | Un archivo a la vez, arrastrar o elegir (cámara en el celular); el tipo y el tamaño se avisan con el mensaje del servidor |
| Fotos y documentos de un registro | `AttachmentGallery` | Miniaturas cargadas al verse, visor, PDF en pestaña nueva; anular con motivo, nunca borrar |
| Colección dentro de un registro | Tabla + modal, o `EditableList` para filas cortas (hasta ~5 campos por fila) | En memoria, se guarda con el padre. **El botón "Agregar …" va en el encabezado de su sección, a la derecha** (`FormSection` con `onAdd`; `EditableList` ya lo trae); sin permiso, no aparece. En el teléfono, una tarjeta por fila |
| Confirmar | `ConfirmDialog` | Toda acción destructiva o irreversible. El texto nombra el registro: `¿Eliminar "X"?` |
| Avisos | `ToastService` (`showSuccess`, `showError`) | Toda escritura avisa el resultado. Los errores muestran el mensaje del servidor |

### Botones

- **Un solo botón principal por vista o diálogo.** En diálogos: Cancelar (texto) a la izquierda, Guardar (contenido, `secondary`) a la derecha.
- Texto con mayúscula solo al inicio: "Guardar cambios", "Nuevo registro".
- Mientras la acción corre: deshabilitado y con el gerundio ("Guardando…"). Nunca un clic sin respuesta.
- Género gramatical correcto en títulos y botones ("Nueva", "Crear la primera"; prop `feminine` en `MasterPage`).

### Estados de una pantalla

Toda pantalla con datos resuelve cuatro estados:

| Estado | Cómo se ve |
| --- | --- |
| Primera carga | Texto "Cargando…" o indicador centrado |
| Recarga | Los datos siguen visibles, atenuados, con barra de progreso arriba. Nada salta |
| Vacío | Mensaje que explica por qué ("No hay resultados con esos filtros", "Todavía no hay registros") y, si aplica, la acción para salir de ahí |
| Error | `showError` con el mensaje del servidor; los datos anteriores no se borran |

### Diálogos de formulario

- Un clic fuera **no** cierra (perdería lo escrito). Se cierra con Cancelar, ✕ o Esc; si hay cambios sin guardar, pide confirmación.
- Ancho: `sm` para catálogos, `md` para formularios con secciones, `lg`/`xl` para agregados. En teléfono, los largos ocupan la pantalla completa.
- Errores de validación junto al campo, no solo arriba. Los de una colección completa, debajo de la colección.
- Obligatorios marcados con `*` en la etiqueta.

## Agregado en modal con dirección propia

[DEC-028](../decisiones/DEC-028-agregado-modal-ruta-pestanas.md). Referencia: `ui-component/extended/RouteDialog.jsx`.

- **Listado → detalle**, sin salir del listado: un modal grande (`maxWidth="lg"`, pantalla completa en móvil) con su propia ruta. El listado ofrece "Ver detalle".
- **Detalle y formulario son la misma vista.** Encabezado con identidad, estado y autoría, y una X. Pestañas por parte del agregado, con conteo. Una pestaña de datos editable y las colecciones que se guardan con el agregado en su propia pestaña; un solo Guardar (deshabilitado sin cambios) y "Descartar cambios". Una pestaña con errores se marca con `*`; la de datos, con `•` si tiene cambios sin guardar y su Guardar no está a la vista.
- **Actos con su propio diálogo** (transiciones, hijos con transacción propia) se guardan solos desde su pestaña: un Guardar visible ahí haría creer que guarda el acto.
- **Al crear**, solo las pestañas del formulario; las demás se habilitan al guardar, sin salir del modal (la ruta pasa de `/new` a `/:id`).
- **Resumen al lado** en pantallas anchas: columna fija a la izquierda con las cifras clave calculadas por el servidor; en pantallas chicas, primera pestaña.
- Pie: acciones destructivas a la izquierda; Cerrar y la acción principal a la derecha.

## Listado con indicadores y tarjetas

- **Indicadores** arriba del listado (prop `header`): hasta 4, cada uno con ícono, etiqueta, cifra y una línea que explica qué cuenta. Todas las cifras las calcula el servidor; mientras cargan, "—". Un importe en un indicador va completo, nunca abreviado.
- **Tarjetas** (`renderCard`): selector Tarjetas | Tabla junto a las pestañas, recordado por listado; sin elección, la tabla. Mismos filtros, pestañas, paginación y acciones que la tabla.
- **Alertas combinables:** una fila de alertas (con conteo) aparte de las pestañas de estado, que se suma a ellas.

## Accesibilidad (mínimo exigido)

- Contraste: texto **4,5:1**; íconos, bordes de controles y estados **3:1** (WCAG 1.4.3 y 1.4.11).
- Todo botón de solo ícono tiene `aria-label`.
- La información nunca se transmite solo por color: el estado lleva texto, el error lleva mensaje.
- Foco visible en todo control.
- Navegable con teclado: Tab recorre en orden visual; Esc cierra diálogos y menús.

## Diferencias con el Dandelion original

Resueltas en la paleta, no en cada pantalla ([DEC-038](../decisiones/DEC-038-dandelion-base-visual.md)):

| Original | Problema | En esta plantilla |
| --- | --- | --- |
| Botón `primary` blanco sobre `#039BE5` | 3,1:1 | `primary.main` `#0277BD` (4,8:1) |
| Banda `#039BE5 → #00BCD4` con título y migas en blanco | 3,1 y 2,3:1 | `#0277BD → #00838F` (4,8 y 4,5:1) |
| Advertencia naranja de MUI como texto del chip | 3,4:1 | `warning.main` `#B45309` (5,0:1) |
| Íconos de fuente (Ionicons) | Otra dependencia y peso | `@mui/icons-material`, registrados por nombre en `layout/MainLayout/Sidebar/menuIcons.js` |

## Antes de entregar una pantalla

- [ ] Sin hex en el componente; colores por clave de paleta. Revisada en claro y en oscuro.
- [ ] Importes con `fMoneyText`, alineados a la derecha, con `tabular-nums`.
- [ ] Los cuatro estados resueltos (primera carga, recarga, vacío, error).
- [ ] Botones de solo ícono con `aria-label`; estados con texto.
- [ ] **Primero a 360 y 390 px, con toques** (tarjetas con su papel por columna, diálogo a pantalla completa, sin scroll horizontal, áreas táctiles de 44 px, acción principal visible) y **después a 768 y 1440 px** ("Móvil primero").
- [ ] Textos en español, mayúscula solo al inicio, género correcto.
- [ ] Toda escritura avisa el resultado; toda acción destructiva confirma.
- [ ] Secciones con `FormSection`; cada colección se agrega desde el encabezado de su sección.
