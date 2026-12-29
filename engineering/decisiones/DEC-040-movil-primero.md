# DEC-040 — Móvil primero: cada pantalla se diseña y construye desde el celular

**Tipo:** Obligatoria · Base · **ADR:** —

## Contexto

Las pantallas se diseñaban para escritorio y después se "arreglaban" para el celular: tablas con scroll horizontal, botones que no caben, diálogos cortados. Los usuarios de estos sistemas trabajan cada vez más desde el teléfono, y con la PWA ([DEC-039](DEC-039-pwa-opcional.md)) la aplicación se instala ahí.

## Decisión

- **Orden de diseño:** cada pantalla se piensa primero a **360 y 390 px** (teléfono): qué ve el usuario, en qué orden y qué acción es la principal. Después se amplía a tableta (`md`, 900 px) y escritorio (`lg`, 1200 px). La ficha de una pantalla describe primero la vista móvil.
- **Orden de código:** los estilos base son los del teléfono y se amplían hacia arriba con los breakpoints de MUI:
  - `sx={{ flexDirection: { xs: 'column', md: 'row' } }}`, `Grid size={{ xs: 12, md: 6 }}`, `theme.breakpoints.up('md')`.
  - No se escribe primero el escritorio y se corrige con `theme.breakpoints.down(...)`.
  - `useMediaQuery` solo cuando cambia **qué componente** se muestra (tabla ↔ tarjetas, diálogo a pantalla completa), no para estilos.
- **Mínimos del teléfono:** sin scroll horizontal de página; áreas táctiles de al menos 44 × 44 px; la acción principal visible sin desplazarse; listados como tarjetas (`DataTable` ya lo hace por debajo de `md`); diálogos largos a pantalla completa (`BaseDialog fullScreenOnMobile`); texto de al menos 14 px.
- **Verificación en ese orden:** primero a 360 y 390 px, después a 768 y 1440 px, en claro y en oscuro ([DESIGN_SYSTEM](../standards/DESIGN_SYSTEM.md), "Antes de entregar una pantalla"). El verificador funcional prueba el flujo primero en 360 y 390 px.

## Descartado

- **Escritorio primero con adaptación al final:** es lo que produjo las pantallas con scroll horizontal y acciones escondidas.
- **Una aplicación móvil aparte:** duplica pantallas y reglas; la PWA cubre la instalación.

## Qué implica

- El código heredado que usa `breakpoints.down(...)` para decidir qué componente mostrar (`DataTable`, `BaseDialog`) se acepta: cambia el componente, no estilos. El código nuevo prefiere `up(...)`.
- Una pantalla que no cumple los mínimos del teléfono no se entrega aunque se vea bien en escritorio.

## Dónde

[`DESIGN_SYSTEM`](../standards/DESIGN_SYSTEM.md), "Móvil primero" · [`FRONTEND_STANDARD`](../standards/FRONTEND_STANDARD.md), regla 15 · `.claude/agents/implementador.md` · `.claude/agents/verificador-funcional.md`
