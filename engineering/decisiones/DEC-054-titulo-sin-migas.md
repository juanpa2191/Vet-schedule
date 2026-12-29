# DEC-054 — El título de la página va en el panel y en el header, sin migas de pan

**Tipo:** Obligatoria · 2026-12-29 · **ADR:** [0024](../adr/0024-visualStandards.md)

## Contexto

El título salía tres veces: grande sobre la banda de color, en las migas de pan y en el panel de la página. En el teléfono ocupaba buena parte de la primera pantalla antes de llegar al contenido.

## Decisión

- **No hay título ni migas de pan sobre la banda.** El menú lateral ya marca dónde está el usuario.
- **Teléfono (`xs`):** el título va siempre en el header, junto al botón del menú. El panel no lo repite: `MainCard` lleva `hideTitleOnMobile`. La descripción del panel tampoco se muestra.
- **Desde `sm`:** el título va en el panel, con su ícono y su descripción; el header lo muestra solo al bajar.
- **Un solo `h1` por página**, oculto a la vista, para lectores de pantalla (`MainLayout`). El título del header es `aria-hidden`: no se anuncia dos veces.
- El título sale de `handle.title` de la ruta o, si no tiene, del menú. También es el de la pestaña del navegador.
- "Cerrar sesión" está en el menú de la cuenta y fijo al pie del menú lateral.

## Descartado

- **Migas de pan solo en escritorio:** la navegación tiene dos niveles (grupo y página) y el menú lateral ya los muestra. Un agregado con rutas propias usa `RouteDialog` ([DEC-028](DEC-028-agregado-modal-ruta-pestanas.md)).

## Dónde

`client/src/layout/MainLayout/`: `index.jsx`, `Header/Header.jsx`, `Sidebar/SidebarFooter.jsx` · `client/src/ui-component/cards/MainCard.jsx`
