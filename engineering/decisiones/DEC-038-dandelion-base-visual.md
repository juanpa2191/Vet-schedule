# DEC-038 — Dandelion Pro como base visual del cliente, migrado a React 19 + Vite + MUI 7

**Tipo:** Vigente · Base · **ADR:** — · **Reemplaza en parte:** la referencia a Berry de [`DESIGN_SYSTEM`](../standards/DESIGN_SYSTEM.md) y [`STACK.md`](../STACK.md)

## Contexto

El sistema de ingeniería de origen usaba el template Berry. Este proyecto tiene licencia de **Dandelion Pro 2.5.1** (React 18, MUI 5, Webpack 5, Redux + saga + Immutable, React Router 5). Usarlo tal cual chocaba con el estándar del cliente (Vite, React Router 7 con `createBrowserRouter`, sin Redux, imports absolutos, `httpCliente` único).

## Decisión

- **Se migra el diseño, no el código.** `client/` es un proyecto nuevo con React 19, Vite 7, MUI 7 y React Router 7 que reproduce el carácter visual de Dandelion:
  - Paleta **Mint** (`blueCyanTheme`) en claro y oscuro (`themes/palette.js`, `colorSchemes` de MUI con variables CSS).
  - Banda de color en degradado de marca (-45°) con la ola decorativa, header flotante que toma el degradado al bajar, sidebar translúcido con desenfoque y los ítems redondeados a la derecha, tarjeta de página estilo `PapperBlock` (`MainCard`), botones en píldora, Open Sans.
  - Login sobre el fondo de pétalos.
- **Ajustes de accesibilidad** (texto 4,5:1, medido): `primary.main` `#0277BD` en lugar de `#039BE5` (botones, 4,8:1); banda de marca `#0277BD → #00838F` en lugar de `#039BE5 → #00BCD4` (el título y las migas van en blanco encima: 4,8 y 4,5:1 contra 3,1 y 2,3:1 del original); `warning.main` `#B45309` en claro (5,0:1) y `error.main` `#FF7B72` en oscuro (5,8:1) para el texto de los chips. El carácter (degradado azul → verde azulado) se mantiene.
- **Sin Redux.** El estado global es la sesión (`AuthContext`) y el tema (`useColorScheme`); el resto es estado local o de la URL.
- **Fuente local** con `@fontsource/open-sans`: sin Google Fonts ni otros recursos de terceros en `index.html` ([FRONTEND_STANDARD](../standards/FRONTEND_STANDARD.md), regla 14).
- **Recursos tomados de Dandelion:** `logo.svg`, `decoration_light.svg`, `decoration_dark.svg`, `petal_bg.svg`, `petal_grey_bg.svg` (en `client/public/images/`). Se usan bajo la licencia Envato del proyecto: **cada proyecto que reutilice la plantilla necesita su propia licencia de Dandelion Pro**, o reemplaza esos archivos.
- **Lo que no se migró** (demos de Dandelion: chat, e-commerce, layouts alternativos, i18n): se toma del paquete original en `../themeforest-…/` cuando un módulo lo necesite, adaptado a este stack.
- *2026-12-01:* los componentes reutilizables (campos, fechas, calendario, gráficos, estados) ya no esperan a un módulo: la plantilla los trae construidos con su stack ([DEC-041](DEC-041-biblioteca-componentes.md)). El calendario de Dandelion no se migró tal cual (usa `moment`, Redux y colores en hex): se rehízo.

## Descartado

- **Usar el `starter-project` de Dandelion tal cual:** Webpack con DLL, Redux + saga + Immutable y React Router 5 contradicen el estándar del cliente y bloquean React 19 y MUI 7.
- **Mantener Berry:** el proyecto ya tiene la licencia y el diseño de Dandelion.

## Qué implica

- Toda pantalla nueva usa las claves de la paleta, nunca hex; se revisa en los dos modos ([DEC-029](DEC-029-modo-oscuro.md)).
- Las transparencias se escriben con los canales del tema (`rgba(${theme.vars.palette.primary.mainChannel} / 0.16)`), no con `alpha(theme.palette…)`: con variables CSS, `theme.palette` es siempre la clara.

## Dónde

`client/src/themes/` · `client/src/layout/` · `client/src/ui-component/cards/MainCard.jsx` · `client/src/views/pages/authentication/Login.jsx` · `client/public/images/`
