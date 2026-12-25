# ADR-0016: Inventario de productos, insumos y medicamentos

## Estado

`Aceptado` el 2026-12-23: Juan lo aprobó con los quince valores de "Decisiones tomadas con Juan" ("Aprobar así", 2026-12-23). Implementado el 2026-12-23 (fase 9, ver "Cambios" y "Aclaraciones de la implementación").

## Fecha

2026-12-23

## Contexto

Juan eligió el inventario como siguiente módulo ("Inventario", 2026-12-23), antes de la caja y la facturación. Una clínica veterinaria compra y guarda medicamentos, vacunas, insumos médicos (jeringas, guantes, gasas, suturas) y productos de venta (alimento, accesorios). Necesita saber cuánto tiene, qué lote vence pronto, qué se gastó y en qué, y que la vacuna aplicada salga del inventario sin un paso aparte.

La caja y la facturación (siguiente módulo sugerido) van a vender productos de este inventario, así que el modelo de producto y de salida tiene que servirle a ese ADR sin rehacerse.

**Fuera de este ADR:** la paginación, los filtros y la búsqueda, que siguen [DEC-013](../decisiones/DEC-013-paginacion.md), [DEC-022](../decisiones/DEC-022-filtros-listados.md) y [DEC-023](../decisiones/DEC-023-indices-catalogos.md); el aislamiento entre clínicas, que sigue [ADR-0015](0015-multiClinic.md) y [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md) sin cambios.

## Problema

1. Cómo se modelan los productos, sus tipos y sus lotes con vencimiento.
2. Cómo se registran las entradas y las salidas, y cómo se sabe cuánto hay sin que el número se desincronice.
3. Qué atenciones clínicas descuentan del inventario, y en qué momento.
4. Cómo se avisa del stock bajo y de lo que está por vencer.
5. Quién puede hacer qué.

## Estado actual

**CONFIRMADO** en el código el 2026-12-23 (`main` en `e114f9e`):

- No hay tablas de productos, lotes ni movimientos. Ningún módulo maneja existencias.
- La vacunación (`tbl_vaccinations`, [ADR-0011](0011-vaccinations.md)) guarda la vacuna del catálogo (`vcn_id`) o escrita, y el laboratorio, el lote y su vencimiento **como texto** que escribe quien registra. Rechaza un lote vencido a la fecha de atención. La vacuna se cierra con la firma del veterinario (`closeVaccination`, bloquea `REGISTRO_CLINICO`); si la registra el veterinario responsable, se guarda y se cierra en un paso.
- El catálogo de vacunas (`tbl_vaccines`) es de cada clínica (`cli_id`), con especie y días de refuerzo; no sabe de marcas ni de existencias.
- La fórmula médica ([ADR-0012](0012-prescriptions.md)) lleva los medicamentos en **texto libre**, "sin catálogo ni inventario" (decisión 3).
- [ADR-0004](0004-integridad-transaccional.md), decisión 6, y el patrón [`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md), regla 3: **los saldos no se guardan, se recalculan bajo bloqueo y se validan**.
- [DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md): importes en `DECIMAL(18,2)` con `Prisma.Decimal`; `money.utils.js` no existe todavía ([`PROJECT_STATE`](../PROJECT_STATE.md), "No implementado"). El guardián `floatingPoint.guard.test.js` prohíbe `Number` y `parseFloat` sobre importes y saldos.
- `LOCK_ORDER` termina las raíces en `REGISTRO_CLINICO`, seguido de `PERFIL`, `USUARIO` y los catálogos.
- `CLINIC_SCOPED_MODELS` (`clinicScope.service.js`) lista las tablas con `cli_id`; el guardián la compara con `schema.prisma` ([ADR-0015](0015-multiClinic.md), decisión 8).
- Áreas registradas en [`MODULE_STANDARD`](../standards/MODULE_STANDARD.md): `auth`, `security`, `app`, `admin` (catálogos), `clinical`, `platform`. Ninguna es para inventario.
- No hay notificaciones ni tareas programadas: cualquier alerta tiene que calcularse al leer.

## Decisión

1. **Área nueva `inventory`** (prefijo `/api/inventory/`, pantallas en `client/src/views/inventory/`), con los módulos `inventory/products` (productos y lotes) e `inventory/stockMovements` (entradas, salidas, ajustes y su historial). No es un catálogo simple (`admin`) ni una atención (`clinical`). Crear un área requiere aprobación ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), paso 6) y una ficha DEC al implementar, como [DEC-046](../decisiones/DEC-046-area-platform.md).

2. **Productos de cada clínica** (`tbl_products`, prefijo `prd`), con `cli_id`. Campos: nombre, **tipo**, unidad, presentación o concentración (texto), laboratorio o marca, código interno o de barras opcional (único por clínica), si maneja lotes, stock mínimo opcional, precio de venta opcional, vacuna del catálogo ligada (solo para el tipo vacuna) y estado activo o inactivo. Un producto con movimientos no se elimina: se inactiva.
   - **Tipos** (código fijo con `CHECK`, como `clr_type`): `MEDICATION` (medicamento), `VACCINE` (vacuna), `MEDICAL_SUPPLY` (insumo médico), `RETAIL` (producto de venta).
   - **Una unidad por producto** de una lista fija (unidad, tableta, cápsula, ml, frasco, ampolla, dosis, sobre, caja, g, kg). Todo entra y sale en esa unidad; no hay conversión de caja a tableta.
   - **Cantidades** en `DECIMAL(12,2)`, recibidas como texto y tratadas con `Prisma.Decimal`, sin redondeo: el validador rechaza más de dos decimales. Admite fracciones (2,5 ml).

3. **Lotes** (`tbl_product_lots`, prefijo `plt`), hijos del producto: número de lote, fecha de vencimiento y costo unitario de la entrada que lo creó (opcional). `UNIQUE (prd_id, plt_number, plt_expiry_date)`: una segunda compra del mismo lote suma al lote existente.
   - Los productos que manejan lotes exigen número y vencimiento. Por defecto manejan lotes los medicamentos, las vacunas y los insumos; los productos de venta no.
   - Un producto **sin lotes** tiene un único lote interno sin número ni vencimiento, creado con el producto. Así todo el stock vive en un lote y hay un solo modelo de cálculo.

4. **Movimientos, solo de inserción** (`tbl_stock_movements`, prefijo `smv`): producto, lote, tipo, cantidad **con signo**, fecha, motivo, autor y, según el tipo, la entrada o el registro clínico de origen. Un movimiento no se edita ni se borra: un error se corrige con un movimiento contrario. Tipos (código con `CHECK` que amarra el signo):

   | Tipo | Signo | Qué es |
   | --- | --- | --- |
   | `ENTRY` | + | Línea de una entrada de compra |
   | `ENTRY_VOID` | − | Reverso de una entrada anulada |
   | `VACCINATION` | − | Dosis aplicada en una vacunación cerrada |
   | `VACCINATION_VOID` | + | Reverso por anulación o corrección de esa vacunación |
   | `PATIENT_USE` | − | Uso en un paciente, con el registro clínico opcional |
   | `INTERNAL_USE` | − | Consumo de la clínica (limpieza, uso general) |
   | `DISPENSE` | − | Entrega o venta al propietario, mientras no exista la caja |
   | `ADJUST_IN` / `ADJUST_OUT` | + / − | Ajuste por conteo físico, con motivo obligatorio |
   | `WRITE_OFF` | − | Baja por vencimiento, daño o pérdida, con motivo obligatorio |

5. **El stock no se guarda: se calcula** como la suma de los movimientos de cada lote, y el del producto como la suma de sus lotes ([ADR-0004](0004-integridad-transaccional.md), decisión 6). Toda salida bloquea el `PRODUCTO`, recalcula el stock del lote bajo ese bloqueo y **rechaza la salida que lo deje negativo** (409, "El lote … tiene … disponibles"). No hay columna de saldo que se desincronice ni que conciliar.

6. **Entrada de compra como documento** (`tbl_stock_entries`, prefijo `sen`, con `cli_id`): fecha, proveedor (texto), NIT del proveedor (opcional), número de factura del proveedor, observaciones y varias líneas. Cada línea crea o reutiliza el lote y genera un movimiento `ENTRY`. Una entrada **se anula** completa, con motivo, solo si después de quitarla ningún lote queda negativo; la anulación genera los `ENTRY_VOID` y la entrada pasa a anulada. No hay órdenes de compra ni catálogo de proveedores.

7. **Salidas de un producto por operación** (uso en paciente, consumo, entrega, ajuste o baja). La pantalla sugiere el lote que vence primero (**FEFO**) y deja elegir otro. Un lote vencido a la fecha de la clínica (`clinicToday`) **solo sale por baja** (`WRITE_OFF`).

8. **La vacunación descuenta del inventario** (cambia [ADR-0011](0011-vaccinations.md)):
   - Un producto de tipo vacuna puede ligarse a una vacuna del catálogo (`prd_vcn_id`). Varias marcas pueden ligarse a la misma vacuna del catálogo.
   - Si la vacuna elegida tiene productos ligados, el formulario ofrece sus lotes con existencias y sin vencer, el que vence primero arriba, y **el lote del inventario es obligatorio**. La vacunación guarda el lote (`plt_id`) y copia de él el número, el vencimiento y el laboratorio, que siguen como evidencia en la historia. Si la vacuna no tiene productos ligados, o es escrita, el lote se escribe como hoy y no descuenta.
   - **Se descuenta una unidad al cerrar** la vacunación (la firma), no al registrarla abierta. Registrar y cerrar en un paso descuenta en ese paso. Si el lote ya no tiene existencias, el cierre responde 409 y pide elegir otro lote o registrar la entrada.
   - Anular una vacunación cerrada devuelve la dosis (`VACCINATION_VOID`); corregir el lote de una cerrada devuelve la del lote anterior y descuenta del nuevo, en la misma transacción.

9. **Recetar no descuenta.** La fórmula es una indicación que el propietario puede comprar fuera; sigue con medicamentos en texto libre ([ADR-0012](0012-prescriptions.md)). Lo que la clínica entrega se registra como salida `DISPENSE` hasta que el ADR de caja y facturación convierta la venta en la salida.

10. **Alertas calculadas al leer**, sin correo ni tareas programadas:
    - **Stock bajo:** el stock sin vencer del producto es menor o igual que su stock mínimo.
    - **Por vencer:** lotes con existencias que vencen dentro de los próximos **60 días**, valor que cada clínica puede cambiar (`cli_inventory_expiry_days`, en los datos de la clínica).
    - **Vencidos:** lotes con existencias y vencimiento anterior a hoy.
    - Se ven en la pantalla de productos (pestañas Todos, Stock bajo, Por vencer, Vencidos) y como indicadores en el inicio para quien tiene permiso de ver el inventario. Los avisos por correo o WhatsApp quedan para el módulo de recordatorios.

11. **Dinero, solo como dato.** El costo unitario de la entrada y el precio de venta del producto son `DECIMAL(18,2)` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)) y son opcionales. Este ADR no calcula el valor del inventario, el costo promedio ni el IVA: eso llega con caja y facturación, que es cuando nace `money.utils.js`.

12. **Varias clínicas** ([ADR-0015](0015-multiClinic.md), decisión 8): `tbl_products`, `tbl_stock_entries` y `tbl_stock_movements` llevan `cli_id NOT NULL`, entran en `CLINIC_SCOPED_MODELS` en la misma migración y sus índices empiezan por `cli_id`. Los movimientos apuntan al producto con FK compuesta `(cli_id, prd_id)` y al registro clínico con `(cli_id, clr_id)`, para que nunca crucen de clínica. Los lotes y las líneas heredan la clínica de su padre. La suite de aislamiento cubre los endpoints nuevos. Una clínica nueva empieza con el inventario vacío.

### Decisiones tomadas con Juan

Propuestas como valores por defecto y aprobadas por Juan el 2026-12-23.

| # | Pregunta | Decisión aprobada | Decisión |
| --- | --- | --- | --- |
| 1 | Dónde vive el inventario | Área nueva `inventory`, prefijo `/api/inventory/` | 1 |
| 2 | Tipos de producto | Medicamento, vacuna, insumo médico y producto de venta | 2 |
| 3 | Productos propios de cada clínica o un catálogo común | De cada clínica, sin catálogo común de la plataforma | 2, 12 |
| 4 | Unidades | Una por producto, sin conversión de caja a tableta; cantidades con dos decimales | 2 |
| 5 | Qué productos exigen lote y vencimiento | Medicamentos, vacunas e insumos; los de venta no (ajustable por producto) | 3 |
| 6 | Se permite stock negativo | No: la salida que lo deja negativo se rechaza | 5 |
| 7 | Cuándo descuenta la vacuna | Al cerrarla (firma), una unidad; anular devuelve la dosis | 8 |
| 8 | Lote de la vacuna escrito a mano cuando hay productos ligados | No: se elige del inventario; sin existencias no se deja cerrar | 8 |
| 9 | La fórmula descuenta | No; la entrega en la clínica es una salida manual hasta que exista la caja | 9 |
| 10 | Uso de insumos en una consulta | Salida manual con el registro clínico opcional, no automática | 4, 7 |
| 11 | Días para "por vencer" | 60, ajustable por clínica | 10 |
| 12 | Alertas | Solo en pantalla (inventario e inicio) | 10 |
| 13 | Proveedores y compras | Proveedor como texto en la entrada; sin órdenes de compra | 6 |
| 14 | Costos y precios | Costo por entrada y precio de venta opcionales, sin valorización ni IVA | 11 |
| 15 | Matriz de permisos | La de "Autorización" | — |

### Aclaraciones de la implementación (2026-12-23)

Lo que el código resolvió distinto o con más detalle que el texto de arriba. Ninguna cambia una decisión aprobada.

- **Sin `tbl_stock_entry_lines`:** las líneas de una entrada son sus movimientos `ENTRY` (con `sen_id`). El costo unitario va en el movimiento (`smv_unit_cost`), no en el lote, porque dos compras del mismo lote pueden costar distinto. Una tabla de líneas habría duplicado producto, lote y cantidad.
- **Un producto no se elimina nunca**, tenga o no movimientos: se inactiva (`ck_products_never_deleted`). Así nadie borra un producto recién creado por error y deja un hueco en el historial de otro lote.
- **El lote de la vacuna se vuelve a revisar al cerrar:** si la vacuna tiene productos y la vacunación no tiene lote (porque se registró antes de crear el producto, o al atender una cita), el cierre responde 400 y pide elegirlo.
- **Los reversos que solo suman** (anular o corregir una vacunación, `VACCINATION_VOID`) no toman el bloqueo `PRODUCTO`: sumar nunca deja un lote negativo. Anular una entrada sí lo toma, porque resta.
- **Alertas como filtro**, no como pestañas: la pantalla de productos (`MasterPage`) ya usa las pestañas para el estado activo o inactivo. El filtro "Alerta" trae Stock bajo, Por vencer y Vencidos; cada fila muestra sus chips y el inicio muestra los conteos.
- **Días para "por vencer"** se editan en Datos de la clínica (`inventoryExpiryDays`, de 1 a 365); el alta de clínicas de la plataforma no los toca y quedan en 60.

## Justificación

- **Movimientos de solo inserción con stock calculado** es lo que ya exige ADR-0004 para los saldos. Da el historial completo (kárdex) sin esfuerzo extra, y una anulación o un fallo parcial no dejan un número guardado distinto de la suma.
- **Todo el stock en lotes**, incluso para productos sin lote, evita dos caminos de cálculo y deja listo el vencimiento cuando un producto empiece a manejarlo.
- **Bloquear el producto** serializa exactamente lo necesario: las salidas de un mismo producto, que es donde se puede vender la última unidad dos veces. Productos distintos no se esperan entre sí.
- **Descontar la vacuna al cerrarla** sigue la regla de la historia clínica: lo cerrado es lo firmado ([ADR-0009](0009-clinicalRecords.md)). Un registro abierto se puede editar o anular libremente sin mover el inventario.
- **No descontar al recetar** refleja que una fórmula es una indicación, no una entrega.
- **Unidades y proveedores simples** cubren a una clínica pequeña; la conversión de unidades y las compras son módulos por sí mismos y se pueden sumar sin cambiar este modelo.

## Alternativas consideradas

### Columna de saldo en el producto o el lote

Lecturas más rápidas, pero es la copia de una suma que ADR-0004 prohíbe: anulaciones y escrituras sueltas la desincronizan. Con el volumen de una clínica, sumar los movimientos de un lote con índice es barato. Si algún día no lo es, se decide con un ADR nuevo y conciliación.

### Productos dentro del área `admin`

`admin` es para catálogos simples (DEC-017). Un producto con lotes, stock y alertas no lo es, y mezclarlo dejaría las entradas y salidas en un área que no les corresponde.

### Descontar la vacuna al registrarla abierta

Más fiel al momento físico, pero cada edición o anulación del borrador movería el inventario. Se descarta (decisión 8).

### Descontar al recetar

Descontaría medicamentos que el propietario compra en otra farmacia.

### Permitir stock negativo con alerta

No bloquea a nadie, pero el número deja de servir. Se descarta; el lote obligatorio y el 409 al cerrar obligan a registrar la entrada que falta.

### Catálogo común de productos de la plataforma

Ahorra digitación, pero cada clínica compra marcas distintas y fija sus precios. Queda para después, como plantilla que se copia, si las clínicas lo piden.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinics ||--o{ tbl_products : "cli_id"
  tbl_vaccines ||--o{ tbl_products : "prd_vcn_id (solo vacunas)"
  tbl_products ||--|{ tbl_product_lots : "prd_id"
  tbl_clinics ||--o{ tbl_stock_entries : "cli_id"
  tbl_stock_entries ||--|{ tbl_stock_entry_lines : "sen_id"
  tbl_product_lots ||--o{ tbl_stock_entry_lines : "plt_id"
  tbl_products ||--o{ tbl_stock_movements : "(cli_id, prd_id)"
  tbl_product_lots ||--o{ tbl_stock_movements : "plt_id"
  tbl_stock_entries ||--o{ tbl_stock_movements : "sen_id (entradas)"
  tbl_clinical_records ||--o{ tbl_stock_movements : "(cli_id, clr_id) opcional"
  tbl_product_lots ||--o{ tbl_vaccinations : "plt_id (nuevo, opcional)"
```

```mermaid
sequenceDiagram
  participant V as Veterinario
  participant Vac as vaccinations.service
  participant Inv as stockMovements (funciones con tx)
  V->>Vac: cerrar vacunación (lote del inventario)
  Vac->>Vac: bloquear REGISTRO_CLINICO → PRODUCTO
  Vac->>Inv: stock del lote bajo bloqueo
  Inv-->>Vac: disponible ≥ 1, o 409
  Vac->>Inv: movimiento VACCINATION (−1, clr_id)
  Vac->>Vac: registro → cerrado · historial · bitácora
```

## Reglas de negocio

Se proponen como invariantes del dominio (se registran en [`DOMAIN_INVARIANTS`](../invariants/DOMAIN_INVARIANTS.md) al implementar):

- El stock de un lote nunca es negativo (bloqueo del producto + revalidación).
- Un movimiento no se edita ni se borra; el signo de la cantidad corresponde a su tipo (`CHECK`).
- Un producto, sus lotes y sus movimientos son de la misma clínica (FK compuestas).
- Un lote vencido solo sale por baja.
- Un lote de un producto que maneja lotes tiene número y vencimiento.
- Una vacunación cerrada con lote del inventario tiene exactamente un movimiento `VACCINATION` neto (las correcciones y anulaciones lo compensan).
- Solo un producto de tipo vacuna se liga a una vacuna del catálogo, y ambos son de la misma clínica.

## Seguridad

- Alcance de clínica por la extensión de Prisma ([DEC-045](../decisiones/DEC-045-alcance-clinica-central.md)); fuera del alcance, 404.
- Las cantidades y los importes se reciben como texto y se validan antes de entrar en `Prisma.Decimal`.
- El administrador de plataforma no ve inventarios.

## Autorización

Rango nuevo 400–419 ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md) se amplía al implementar):

| `per_key` | Qué permite | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- | --- |
| `inventory.products.view` | Ver productos, lotes, stock y alertas | Sí | Sí | Sí |
| `inventory.products.create` / `edit` / `status` | Crear, editar, activar o inactivar productos | Sí | No | No |
| `inventory.movements.view` | Ver el historial de movimientos (kárdex) | Sí | Sí | Sí |
| `inventory.entries.create` | Registrar entradas de compra | Sí | No | Sí |
| `inventory.entries.void` | Anular una entrada | Sí | No | No |
| `inventory.exits.create` | Uso en paciente, consumo y entrega | Sí | Sí | Sí |
| `inventory.adjustments.create` | Ajustes por conteo y bajas | Sí | No | No |

El descuento de la vacuna no exige permisos de inventario: va con `clinical.vaccinations.close` y `correct`.

## Auditoría

Crear, editar e inactivar productos, registrar y anular entradas, y cada ajuste o baja van a la bitácora en la misma transacción ([ADR-0002](0002-auditoria-trazabilidad.md)). Los movimientos son su propio historial: guardan autor, fecha, motivo y origen, y no cambian.

## Validaciones

- Nombre hasta 120 caracteres; presentación y laboratorio hasta 80; código hasta 40.
- Cantidad mayor que cero con hasta dos decimales; costo y precio no negativos con dos decimales.
- Número de lote hasta 40 caracteres. Vencimiento obligatorio si el producto maneja lotes; en una entrada, un lote ya vencido se rechaza.
- Motivo obligatorio (hasta 300 caracteres) en ajustes, bajas y anulaciones.
- Una entrada tiene al menos una línea y no repite producto y lote.

## Integridad de datos

- FK compuestas `(cli_id, prd_id)` y `(cli_id, clr_id)` desde los movimientos; `UNIQUE (cli_id, prd_id)` en productos para sostenerlas.
- `UNIQUE (prd_id, plt_number, plt_expiry_date)` en lotes; `UNIQUE (cli_id, prd_code_active)` para el código.
- `CHECK` del tipo de producto, del tipo de movimiento con su signo, y de la vacuna ligada solo en el tipo vacuna.
- Índices: movimientos por `(plt_id)` para el stock y por `(cli_id, smv_date)` para el historial; lotes por `(prd_id, plt_expiry_date)` para FEFO y alertas.

## Transacciones

Catálogo de operaciones críticas ([ADR-0004](0004-integridad-transaccional.md), decisión 12):

| Operación | Bloqueos | Escrituras | Validaciones | Idempotencia |
| --- | --- | --- | --- | --- |
| Registrar entrada | `PRODUCTO` de cada línea | Entrada, líneas, lotes nuevos, movimientos `ENTRY`, bitácora | Productos activos de la clínica, lotes no vencidos | Clave en la entrada |
| Anular entrada | `PRODUCTO` de sus líneas → `ENTRADA_INVENTARIO` | Movimientos `ENTRY_VOID`, estado de la entrada, bitácora | Entrada vigente; ningún lote negativo después | Precondición de estado + clave |
| Salida, ajuste o baja | `PRODUCTO` | Movimiento, bitácora (ajuste y baja) | Stock del lote; lote vencido solo en baja | Clave en el movimiento |
| Cerrar vacunación con lote | `REGISTRO_CLINICO` → `PRODUCTO` | Movimiento `VACCINATION`, transición del registro | Stock del lote; lote sin vencer a la fecha de atención | La del cierre ([ADR-0009](0009-clinicalRecords.md)) |
| Registrar y cerrar vacunación | `MASCOTA` → `PRODUCTO` | Registro, vacunación, movimiento | Las dos anteriores | Clave del registro |
| Anular o corregir vacunación cerrada | `REGISTRO_CLINICO` → `PRODUCTO` (anterior y nuevo) | Movimientos de reverso y de salida | Stock del lote nuevo | La de la transición |

`LOCK_ORDER` propuesto, con dos entidades nuevas:

```text
CLINICA → PROPIETARIO → MASCOTA → CITA → REGISTRO_CLINICO → PRODUCTO → ENTRADA_INVENTARIO → PERFIL → USUARIO → ESPECIE → RAZA → VACUNA
```

Para anular una entrada, el service lee sus líneas para saber qué productos bloquear; como las líneas no cambian, después del bloqueo vuelve a leer la entrada y verifica su estado. Al cerrar o corregir una vacunación pasa lo mismo con el lote: se lee antes para saber qué producto bloquear y, tomado el bloqueo, se verifica que el lote del registro siga siendo ese (si cambió, 409 y se reintenta desde la pantalla).

## Concurrencia

Dos salidas del último disponible de un lote: la segunda espera el bloqueo del producto, recalcula y recibe 409. Dos envíos de la misma entrada con la misma clave crean una sola. Se prueba en vivo con envíos simultáneos, como la agenda.

## Fuente de verdad

Los movimientos. El stock de un lote es la suma de sus movimientos; el del producto, la suma de sus lotes. La vacunación guarda una copia del número, el vencimiento y el laboratorio del lote como evidencia clínica, no como fuente del stock.

## Inmutabilidad

Movimientos y líneas de entrada no se editan ni se borran. Un producto con movimientos no se elimina. Una entrada anulada no vuelve a vigente.

## Consecuencias

### Positivas

- La clínica sabe qué tiene, qué vence y en qué se gastó, con un historial completo.
- La vacuna aplicada sale del inventario sin un paso aparte y la historia queda con el lote real.
- La caja podrá vender productos de este modelo agregando un tipo de salida.

### Negativas

- Cerrar una vacuna ahora depende de que el inventario esté al día: sin la entrada registrada no se deja cerrar.
- Cada listado de productos suma movimientos; hay que cuidar los índices.
- Un área y dos entidades de bloqueo nuevas.

## Riesgos

- **Inventario inicial:** una clínica que empieza tiene que cargar lo que ya tiene. Se hace con una entrada (proveedor "Inventario inicial") o con ajustes, o desde la carga con Excel (fase 11, ver "Cambios").
- **Bloqueo al cerrar vacunas** si el inventario no está al día (decisión aprobada 8). Si molesta en la práctica, se cambia a permitir el lote escrito.
- **Medicamentos de control especial:** en Colombia llevan un libro oficial que este módulo no reemplaza. Pendiente de validación, como en [ADR-0012](0012-prescriptions.md).

## Impacto técnico

### Frontend

Grupo de menú "Inventario" con Productos (lista con stock y pestañas de alertas, ficha con lotes y movimientos), Entradas (lista, alta con líneas, anulación) y Movimientos (historial con filtros). Diálogos de salida, ajuste y baja desde la ficha del producto. Selector de lote en el diálogo de vacunación. Indicadores de stock bajo y por vencer en el inicio. Móvil primero ([DEC-040](../decisiones/DEC-040-movil-primero.md)).

### Backend

Módulos `inventory/products` e `inventory/stockMovements`; funciones que reciben el `tx` para que `clinical/vaccinations` registre y revierta el descuento sin abrir otra transacción ([`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md), regla 2). Reglas puras en `inventoryTerms.js` (signo por tipo, FEFO, alertas). `PRODUCTO` y `ENTRADA_INVENTARIO` en `LOCKABLE` y `LOCK_ORDER`; tres modelos nuevos en `CLINIC_SCOPED_MODELS`.

### Base de datos

Migraciones: `tbl_products`, `tbl_product_lots`, `tbl_stock_entries`, `tbl_stock_entry_lines`, `tbl_stock_movements`; `cli_inventory_expiry_days` en `tbl_clinics`; `plt_id` opcional en `tbl_vaccinations`; páginas y permisos 400–419. Las vacunaciones existentes conservan su lote escrito; no hay migración de datos.

### Infraestructura

No aplica: sin dependencias nuevas ni tareas programadas.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Productos | No existen | Por clínica, con tipo, unidad y lotes | Todo |
| Stock | No existe | Calculado desde movimientos, nunca negativo | Movimientos y bloqueo del producto |
| Entradas | No existen | Documento con líneas, anulable | Todo |
| Vacunación | Lote escrito | Lote del inventario, descuento al cerrar | Selector de lote y descuento en el cierre |
| Fórmula | Texto libre | Igual (no descuenta) | Ninguna |
| Alertas | No existen | Stock bajo, por vencer y vencidos en pantalla | Consultas y pestañas |

## Brechas identificadas

- ~~Carga masiva del inventario inicial desde Excel.~~ Hecha en la fase 11 (2026-12-25).
- Conversión de unidades (comprar por caja, entregar por tableta).
- Catálogo de proveedores y órdenes de compra.
- Valor del inventario y costo promedio; venta desde la caja (ADR de caja y facturación).
- Descuento automático de insumos por tipo de atención (kits por consulta o cirugía).
- Avisos por correo o WhatsApp de stock bajo y vencimientos (módulo de recordatorios).
- Libro de medicamentos de control especial (pendiente legal).
- Traslados entre sedes de una misma clínica.

## Plan de implementación

Fase 9 de [`docs/plan-v1.md`](../../docs/plan-v1.md), con sus 21 fichas. Reporte en [`0016-inventory/2026-12-23-alta/`](0016-inventory/2026-12-23-alta/01-implementacion.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-23 | Alta: productos, lotes, entradas, salidas, ajustes, bajas, historial, alertas y lote del inventario en la vacunación | [`0016-inventory/2026-12-23-alta/`](0016-inventory/2026-12-23-alta/01-implementacion.md) | Terminado |
| 2026-12-24 | Carga inicial del inventario desde Excel (fase 11, bloque C) | [`0016-inventory/2026-12-24-carga-excel/`](0016-inventory/2026-12-24-carga-excel/01-implementacion.md) | Terminado el 2026-12-25 |

## ADR relacionados

[ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0003](0003-autorizacion-permisos.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0009](0009-clinicalRecords.md), [ADR-0011](0011-vaccinations.md), [ADR-0012](0012-prescriptions.md), [ADR-0015](0015-multiClinic.md).

## Referencias

[DEC-013](../decisiones/DEC-013-paginacion.md), [DEC-022](../decisiones/DEC-022-filtros-listados.md), [DEC-023](../decisiones/DEC-023-indices-catalogos.md), [DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md), [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md), [DEC-047](../decisiones/DEC-047-area-inventory.md), [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md), [`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md).
