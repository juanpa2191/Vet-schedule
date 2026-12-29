# ADR-0024: Estándares visuales compartidos con la plantilla

## Estado

`Aceptado` el 2026-12-29: Juan pidió traer todas las decisiones de visualización de la plantilla full-stack para trabajar con ellas las mejoras y los módulos nuevos, y eligió la recomendación de campos visibles en el teléfono.

## Contexto

Este proyecto nació de la plantilla. Después de separarse, la plantilla incorporó mejoras de interfaz probadas en otro proyecto (commit `82ad618`). Aquí los listados tenían filtros en un panel flotante y tarjetas de teléfono con todas las columnas. Además, la captura de decimales trataba todo punto como separador de miles: un precio `1500.50` se guardaba como `150050.00` y un peso `12.5` como `125.000`.

## Decisión

1. Se adoptan cinco decisiones, renumeradas porque DEC-042 a DEC-049 ya tenían dueño aquí:

   | Plantilla | Aquí | Tema |
   | --- | --- | --- |
   | DEC-042 | [DEC-050](../decisiones/DEC-050-opciones-filtros-segun-datos.md) | Opciones de los filtros según los datos |
   | DEC-043 | [DEC-051](../decisiones/DEC-051-filtros-en-encabezado.md) | Filtros en el encabezado y panel en el teléfono |
   | DEC-044 | [DEC-052](../decisiones/DEC-052-crear-desde-desplegable.md) | "+" para crear desde un desplegable |
   | DEC-045 | [DEC-053](../decisiones/DEC-053-campos-visibles-en-movil.md) | Campos visibles en el teléfono y semáforo |
   | DEC-046 | [DEC-054](../decisiones/DEC-054-titulo-sin-migas.md) | Título sin repetir ni migas de pan |

2. **Se trae la interfaz, no el servidor.** La plantilla usa ids enteros y no separa por clínica; aquí siguen los UUID ([ADR-0014](0014-domainIds.md)) y el alcance por clínica ([ADR-0015](0015-multiClinic.md)). Del servidor solo entran las utilidades de filtros.
3. **Se conserva lo propio:** el cambio obligatorio de contraseña (`MainLayout`, `BaseDialog closable`), las etiquetas de `StatusTabs`, los tipos de campo de `MasterDialog` y los nombres de propiedades de `MasterPage`.
4. **Punto decimal al escribir** (completa a [DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)): con coma, los puntos son miles. Sin coma, `1.234` y `1.234.567` son miles; cualquier otro punto único es decimal (`1500.50`, `12.5`). También es decimal si el entero es 0 (`0.750`) y, en los campos de tres decimales (el peso), todo punto único (`1.500` kg es kilo y medio).

## Campos visibles en el teléfono

Elegidos el 2026-12-29 (DEC-053). Lo demás va en "Ver detalle".

| Listado | A la vista | Semáforo |
| --- | --- | --- |
| Propietarios | Nombre · autorización · móvil | Amarillo sin autorización o inactivo |
| Mascotas | Nombre y foto · historia · propietario | Activa o inactiva |
| Productos | Producto · stock · alertas | Rojo vencido; amarillo stock bajo, por vencer o inactivo |
| Ventas | Comprador · total · número | Amarillo abierta; rojo descartada |
| Caja | Cajero · estado · apertura | Amarillo turno abierto |
| Recordatorios | Mascota · estado · fecha programada | Rojo fallido; amarillo pendiente |
| Entradas | Proveedor · fecha · factura | Rojo anulada |
| Movimientos | Producto · cantidad · fecha | Sin semáforo |
| Clínicas | Nombre · estado · ciudad | Amarillo suspendida |
| Servicios | Nombre · precio | Activo o inactivo |
| Vacunas | Nombre · refuerzo · especie | Activa o inactiva |
| Razas | Nombre · especie | Activa o inactiva |
| Municipios | Municipio · departamento | Activo o inactivo |
| Especies | Nombre · estado | Activa o inactiva |
| Usuarios | Nombre · perfil | Activo o inactivo |
| Perfiles | Nombre · estado · usuarios | Activo o inactivo |

## Consecuencias

- Un listado nuevo declara el papel de cada columna y la columna de cada filtro; antes se le pregunta a Juan qué se ve en el teléfono.
- Los listados actuales con desplegables siguen con sus opciones fijas o del catálogo, y los formularios actuales no llevan "+" todavía: está en la [deuda](../debt/TECHNICAL_DEBT.md).
- Traer cambios futuros de la plantilla exige comparar números de DEC y nombres de propiedades, no copiar encima.

## Cambios

| Fecha | Cambio | Estado |
| --- | --- | --- |
| 2026-12-29 | [Traer los estándares visuales de la plantilla](0024-visualStandards/2026-12-29-plantilla/desglose.md) | Terminado: [qa-2](0024-visualStandards/2026-12-29-plantilla/qa-2.md) aprobada |
