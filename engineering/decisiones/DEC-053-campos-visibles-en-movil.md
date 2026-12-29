# DEC-053 — Antes de construir un listado se pregunta qué se ve en el teléfono; la tarjeta lleva un semáforo

**Tipo:** Obligatoria · 2026-12-29 · **ADR:** [0024](../adr/0024-visualStandards.md) · **Completa:** [DEC-040](DEC-040-movil-primero.md)

## Contexto

Las tarjetas del teléfono mostraban todas las columnas de la tabla y eran largas: había que desplazarse mucho para encontrar un registro.

## Decisión

**Siempre se le pregunta al usuario, antes de construir** un listado nuevo o de cambiar las columnas de uno que ya existe:

1. **¿Qué campos quedan visibles** en la tarjeta del teléfono?
2. **¿Qué campos van en el detalle**, al desplegarla?

- La pregunta lleva una **recomendación** según la finalidad del módulo. El punto de partida son **dos visibles**: el que identifica el registro (nombre, razón social) y el que dice si hay que hacer algo con él (una fecha, un saldo, un estado).
- **No se construye hasta que responda.** La respuesta queda en la spec del módulo.
- Se define en el código de cada pantalla, con el papel de cada columna:

| `mobile` | Dónde sale en la tarjeta |
| --- | --- |
| `title` | Encabezado: lo que identifica el registro |
| `summary` | A la derecha del título. Con al menos uno, la tarjeta es compacta y lo demás queda en "Ver detalle" |
| `caption` | Línea pequeña debajo del título |
| `badge` | El estado: junto a las acciones o, en la tarjeta compacta, en el detalle |
| `footer` | Al pie del detalle (la última modificación) |
| `hidden` | No sale |
| sin valor | Dato del detalle, en dos columnas; vacío no ocupa lugar |

`renderMobile` cambia cómo se ve en la tarjeta; `desktop: false` quita la columna de la tabla.

## Semáforo

Franja de color a la izquierda de la tarjeta (prop `signal` de `DataTable`): **verde**, nada pendiente; **amarillo**, falta algo (borrador, por vencer, inactivo); **rojo**, vencido, anulado o con deuda. En amarillo y rojo la etiqueta se lee sin abrir el detalle; en verde solo va la franja, con el estado para el lector de pantalla. En pantalla grande no cambia nada.

## Dónde

`client/src/ui-component/extended/DataTable.jsx` · `client/src/utils/signal.js` · `client/src/themes/palette.js` (`signal`) · Ejemplos: `views/security/profiles/ProfilePage.jsx`, `views/security/users/UserPage.jsx` y `/dev/components`, "Listado" · Lo elegido para cada listado de este proyecto (2026-12-29): [ADR-0024](../adr/0024-visualStandards.md)
