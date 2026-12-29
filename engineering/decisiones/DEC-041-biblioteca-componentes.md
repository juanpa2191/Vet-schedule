# DEC-041 — Biblioteca de componentes reutilizables y tests del cliente

**Tipo:** Obligatoria · Base · **ADR:** — · **Completa:** [DEC-038](DEC-038-dandelion-base-visual.md)

## Contexto

DEC-038 migró el diseño de Dandelion y dejó los componentes de formulario, fechas, calendario y gráficos "para cuando un módulo los necesite". Para una plantilla de la que nacen otros proyectos, ese criterio no sirve con piezas que casi todos los módulos usan: el primer módulo que las necesitara las habría construido a su manera, y cada proyecto tendría su propio campo de importe o de fecha. El calendario de Dandelion, además, no se podía copiar: usa `moment`, Redux y colores en hex.

## Decisión

- **La plantilla trae los componentes reutilizables ya construidos**, como envoltorios de MUI que traen las reglas de serie (react-hook-form, mensajes en español, paleta, móvil primero, formato de dato del servidor), organizados en `client/src/ui-component/`:
  - `forms/`: `TextInput`, `NumberField`, `MoneyField`, `PercentField` (sobre `DecimalField`), `SearchSelect`, `CheckboxField`, `SwitchField`, `RadioGroupField`, `DateField`, `DateTimeField`, `DateRangeField`, `FormSection`, `EditableList` (agregada el 2026-12-02), `SearchInput`.
  - `display/`: `LabelValue`, `EmptyState`, `ErrorState`, `Spinner`, `StatCard`, `UserAvatar`.
  - `calendar/EventCalendar` y `charts/ChartCard`.
  - Utilidades: `formatNumber.js` (`fMoneyText`, `fPercentText`, `fNumber`, `fTerm`), `decimalInput.js`, `dateValue.js`, `text.js`.
- **Dependencias:** `@mui/x-date-pickers` 9 (selectores de fecha, con `date-fns` y en español), `react-big-calendar` (calendario, con `date-fns`, sin `moment`), `@mui/x-charts` 9 (gráficos, mismo ecosistema que MUI). Todas admiten React 19 y MUI 7.
- **Contratos con el servidor:** un importe o porcentaje viaja como texto (`"1234.50"`, DEC-024); una fecha sin hora como `"AAAA-MM-DD"`; una fecha y hora como ISO en UTC (DEC-009). Ningún componente pasa un importe por `Number`.
- **Tests del cliente con Vitest + Testing Library** (`client/test/`, espejo de `src/`, con jsdom). Cada componente y utilidad compartida tiene sus tests; corren en el CI (`npm test` en el job del cliente).
- **Página de muestra** `/dev/components`, solo en desarrollo (`import.meta.env.DEV`; no entra al build de producción): cada componente con sus variantes y el valor que recibiría el servidor. Se revisa en 360 y 390 px y 768 y 1440 px, en claro y oscuro.
- **Todo componente compartido nuevo** sigue este mismo camino: carpeta de su grupo, nombre según el catálogo, tests, fila en [`REUSE_CATALOG`](../REUSE_CATALOG.md) y ejemplo en la página de muestra.

## Descartado

- **Construirlos cuando un módulo los necesite** (lo que decía DEC-038): cada proyecto terminaba con su propia versión.
- **Migrar el calendario de Dandelion:** `moment`, Redux y colores en hex; se rehízo con el stack de la plantilla.
- **`react-apexcharts`** (lo que preveía `STACK.md`): `@mui/x-charts` comparte tema, variables CSS y accesibilidad con MUI.

## Qué implica

- Una pantalla nueva arma sus formularios y estados con estos componentes; no escribe `TextField` con `Controller` a mano.
- `GenericFormSection` (campos declarados en un arreglo) sigue sirviendo a usuarios y perfiles; un formulario nuevo usa los campos de `forms/` dentro de `FormSection`.
- `react-big-calendar` publica su código con la transformación JSX clásica: React avisa en la consola **solo en desarrollo**. No afecta el funcionamiento (deuda registrada).

## Dónde

`client/src/ui-component/{forms,display,calendar,charts}/` · `client/src/utils/{formatNumber,decimalInput,dateValue,text}.js` · `client/src/App.jsx` (`LocalizationProvider`) · `client/src/themes/overrides.js` (`MuiPickersTextField`) · `client/src/views/dev/components/` · `client/test/` · `client/vite.config.js` (`test`)
