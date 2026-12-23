# ADR-0017: Caja y facturación electrónica

## Estado

`Aceptado` el 2026-12-23: Juan lo aprobó con los quince valores de "Decisiones tomadas con Juan" ("Aprobar así", 2026-12-23). Implementado el 2026-12-23 con el proveedor simulado (fase 10, ver "Cambios" y "Aclaraciones de la implementación"). Siguen abiertas las preguntas de "Decisiones que solo toma Juan" (proveedor, modelo comercial, cuentas), que solo bloquean el adaptador real.

## Fecha

2026-12-23

## Contexto

Juan pidió avanzar con la caja y la facturación ("Avanza con caja y facturación", 2026-12-23), el módulo que sigue al inventario ([ADR-0016](0016-inventory.md)). Una clínica veterinaria cobra consultas, vacunas, procedimientos y productos (medicamentos, alimento, accesorios), lleva el efectivo de cada turno y, en Colombia, casi siempre tiene que expedir **factura electrónica de venta** validada por la DIAN.

El inventario dejó dos puntos esperando este ADR: la entrega al propietario como salida manual `DISPENSE` "hasta que exista la caja" (ADR-0016, decisión 9) y los precios sin IVA ni valorización (decisión 11), que dejan aquí el nacimiento de `money.utils.js` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)).

**Fuera de este ADR:** cuentas por cobrar y abonos, nómina, contabilidad (asientos, plan de cuentas), retenciones en la fuente, ICA e impuesto al consumo, pagos en línea y datáfonos integrados, documento soporte de compras, recepción de facturas de proveedores (RADIAN) y reportes exportables a Excel ([DEC-027](../decisiones/DEC-027-reportes-listados.md)). La paginación, los filtros y la búsqueda siguen [DEC-013](../decisiones/DEC-013-paginacion.md), [DEC-022](../decisiones/DEC-022-filtros-listados.md) y [DEC-023](../decisiones/DEC-023-indices-catalogos.md); el aislamiento entre clínicas sigue [ADR-0015](0015-multiClinic.md) y [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md).

## Problema

1. Qué se cobra (servicios, productos, atenciones de la historia clínica) y con qué precio e IVA.
2. Cómo se registra un cobro y sus medios de pago, y cómo cuadra el efectivo de cada turno.
3. Cómo se numera y se envía a la DIAN la factura electrónica, y qué pasa si la DIAN la rechaza o el proveedor no responde.
4. Cómo se corrige o se devuelve una venta ya facturada.
5. Cómo encaja con el inventario, con varias clínicas y con quien puede hacer qué.

## Estado actual

**CONFIRMADO** en el código el 2026-12-23 (`main` en `7763843`):

- No hay tablas de ventas, pagos, cajas, servicios cobrables ni documentos electrónicos. No hay integraciones externas ([`ARCHITECTURE`](../ARCHITECTURE.md): solo se listan las que existen; hoy ninguna).
- `tbl_products` tiene `prd_sale_price DECIMAL(18,2)` opcional, sin IVA. Los movimientos de inventario (`tbl_stock_movements`) tienen tipos fijos con `CHECK` de signo; `DISPENSE` es la entrega al propietario.
- `tbl_clinics` guarda nombre, NIT (`cli_tax_id`, validado con dígito de verificación por `taxId.utils.js`), dirección, ciudad en texto, teléfono y correo. No guarda régimen de IVA, responsabilidades fiscales ni municipio con código DANE.
- `tbl_owners` guarda tipo de documento (`CC`, `NIT`, `CE`, `PAS`, `TI`, `OTHER`), número, nombre, celular, correo opcional, dirección y ciudad en texto.
- La fórmula médica numera por clínica con el máximo más uno bajo bloqueo (`prs_number`, [ADR-0012](0012-prescriptions.md)).
- `money.utils.js` no existe; el guardián `floatingPoint.guard.test.js` ya prohíbe `Number` y `parseFloat` sobre importes.
- No hay tareas programadas: `server/src/cron/` no existe y `node-cron` no está instalado ([`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md)).
- No hay utilidad de cifrado; los secretos solo viven en `server/.env`.
- `pdfkit` ya está instalado ([ADR-0012](0012-prescriptions.md)).

**Marco de la factura electrónica en Colombia** (INFERIDO de fuentes públicas el 2026-12-23; lo confirman el contador de cada clínica y el proveedor elegido):

- La factura electrónica de venta (FEV) es un XML UBL 2.1 firmado digitalmente, con su CUFE, que la DIAN valida **antes** de entregarse al comprador; las notas crédito llevan CUDE y referencian la factura. Una factura validada no se anula ni se edita: se corrige con nota crédito. Reglas vigentes: Resolución DIAN 000165 de 2023 (anexo técnico 1.9), compilada en la resolución única 000227 de 2025.
- Para facturar, la clínica se habilita como facturador electrónico (RUT) y pide a la DIAN una **resolución de numeración**: prefijo, rango desde y hasta, y vigencia.
- Hay tres formas de emitir: la solución gratuita de la DIAN (manual, en su portal, sin API), un software propio habilitado (XML, firma con certificado digital y validación propios) o un **proveedor tecnológico** autorizado que recibe los datos de la venta por API y hace el resto.
- El documento equivalente electrónico POS solo sirve para ventas que no superen 5 UVT (UVT 2026: $52.374, tope $261.870) y no da al comprador derecho a deducir; la factura electrónica sirve para cualquier monto.
- Las personas naturales no responsables de IVA no están obligadas a facturar; muchas clínicas pequeñas lo son.

## Decisión

1. **Área nueva `billing`** (prefijo `/api/billing/`, pantallas en `client/src/views/billing/`), con los módulos `billing/cashSessions` (turnos de caja), `billing/sales` (ventas, cobros y notas crédito), `billing/electronicDocuments` (envío al proveedor y su estado) y `billing/billingSettings` (datos fiscales, numeración y proveedor). El catálogo de servicios cobrables va en `admin/services`, con el patrón de catálogos ([DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md)). Crear un área requiere aprobación y una ficha DEC, como [DEC-047](../decisiones/DEC-047-area-inventory.md).

2. **Servicios cobrables de cada clínica** (`tbl_services`, prefijo `svc`, con `cli_id`): nombre, código opcional, precio, tratamiento de IVA, estado y, opcionalmente, el tipo de atención que cobran (`CONSULTATION`, `VACCINATION`), para sugerirlos (decisión 6). Ejemplos: consulta general, consulta de urgencias, aplicación de vacuna, baño, curación.

3. **IVA por producto y por servicio, con precio final:**
   - Tratamientos fijos (`CHECK`): `IVA_19`, `IVA_5`, `EXEMPT` (exento, 0 %) y `EXCLUDED` (excluido). Los productos ganan esta columna; los existentes quedan en `IVA_19` hasta que la clínica los revise.
   - **El precio que se escribe es el precio final, con IVA incluido**, el que ve el propietario en el mostrador. La base y el IVA de cada línea se calculan con `money.utils.js` (nace aquí, [DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)): base = precio ÷ (1 + tarifa), redondeada por línea medio hacia arriba; IVA = precio − base. El total del documento es la suma de las líneas.
   - La clínica declara si es **responsable de IVA**. Si no lo es, ninguna línea discrimina IVA aunque el producto tenga tarifa.
   - El sistema no sugiere qué tarifa corresponde a cada producto o servicio: la define el contador de la clínica.

4. **Venta como documento** (`tbl_sales`, prefijo `sal`, con `cli_id`), con estados:
   - `OPEN` (abierta): la cuenta en preparación, editable; la puede armar recepción o el veterinario durante la atención. Una abierta se puede descartar; no tiene número.
   - `PAID` (pagada): confirmada con sus pagos, numerada e inmutable.
   - Comprador: un propietario de la clínica o **consumidor final**; mascota opcional.
   - Líneas (`tbl_sale_lines`, prefijo `sln`): servicio o producto, cantidad (`DECIMAL(12,2)`, como en el inventario), precio unitario, descuento en valor opcional, y la tarifa de IVA, la base, el IVA y el total **copiados** en la línea al confirmar, para que un cambio posterior de precio o tarifa no altere lo vendido. Una línea puede apuntar a una atención cerrada (`clr_id`, decisión 6).

5. **Pago completo al confirmar.** Uno o varios pagos (`tbl_sale_payments`, prefijo `spy`) por medio: efectivo, tarjeta débito, tarjeta crédito, transferencia u otro, con referencia opcional (número de aprobación, comprobante). La suma de los pagos es igual al total; el efectivo puede superarlo y la diferencia se devuelve como cambio. **Sin crédito, abonos ni saldos por cobrar** en esta fase, y sin integración con datáfonos ni pasarelas: se registra el medio.

6. **Cobrar lo atendido, con sugerencias, no con cargos automáticos.** Al elegir el propietario, la venta lista sus consultas y vacunaciones **cerradas** de los últimos 30 días que no se han cobrado; quien cobra elige cuáles agregar.
   - Una consulta se agrega con el servicio ligado al tipo `CONSULTATION` (o el que se elija).
   - Una vacunación con lote del inventario se agrega con su producto y su precio, **sin volver a descontar** el stock: ya salió al cerrarla (ADR-0016, decisión 8). Sin producto ligado, con el servicio de tipo `VACCINATION`.
   - **Una atención se cobra una sola vez:** un `UNIQUE` sobre la atención en las líneas de ventas pagadas lo garantiza en la BD.
   - Botón "Cobrar" desde la ficha de la mascota y desde una cita atendida, que abre la venta con el propietario y la atención ya elegidos.

7. **Turno de caja por usuario** (`tbl_cash_sessions`, prefijo `csh`, con `cli_id`):
   - Quien cobra abre su turno con una base en efectivo. **Un turno abierto por usuario**; cobrar, con cualquier medio, exige el turno abierto de quien cobra, para que el cierre muestre todo lo recibido.
   - Ingresos y egresos manuales de efectivo con motivo (`tbl_cash_movements`, prefijo `cmv`): un pago menor, un retiro para consignar.
   - **Cierre con arqueo:** quien cierra escribe el efectivo contado; el sistema calcula el esperado (base + efectivo cobrado − cambio entregado + ingresos − egresos − reembolsos en efectivo) y guarda las dos cifras y la diferencia. Un turno cerrado no se edita; una diferencia no se corrige, queda como evidencia. El cierre muestra los totales por medio de pago y se puede descargar en PDF (`pdfkit`).
   - El Administrador puede cerrar el turno que otro dejó abierto, con motivo.
   - El esperado, como todo saldo, **se calcula** desde los pagos y movimientos ([ADR-0004](0004-integridad-transaccional.md), decisión 6); solo el contado y la diferencia del cierre se guardan, porque son el acta del arqueo.

8. **La venta mueve el inventario** (cambia [ADR-0016](0016-inventory.md)):
   - Tipos de movimiento nuevos: `SALE` (−, con la venta de origen) y `SALE_RETURN` (+, con la nota crédito de origen).
   - Confirmar una venta con productos bloquea cada `PRODUCTO`, revalida el stock del lote (sin vencer, nunca negativo, FEFO sugerido) y crea los `SALE`. Sin existencias, 409 y no se confirma nada.
   - `DISPENSE` se mantiene solo para entregas **sin cobro** (muestras, cortesías).

9. **Dos modos de documento por clínica:**
   - **Sin facturación electrónica** (por defecto al crear la clínica): la venta pagada recibe un número de **recibo de caja** interno, consecutivo por clínica con prefijo `RC`, impreso con la leyenda "Este documento no es una factura". Sirve a las clínicas no obligadas a facturar y a las que aún no se habilitan. Si una clínica obligada lo usa, la responsabilidad es suya; la pantalla de configuración lo advierte.
   - **Con facturación electrónica:** toda venta pagada genera una **factura electrónica de venta**, también a consumidor final y por montos pequeños. El documento equivalente POS electrónico queda fuera: exige una segunda numeración, solo sirve hasta 5 UVT y no aporta nada que la factura no cubra.
   - La clínica pasa al modo electrónico cuando tiene datos fiscales completos, una resolución vigente y el proveedor configurado con una prueba de conexión exitosa. No vuelve al modo interno sin el Administrador de plataforma.

10. **Numeración bajo bloqueo:**
    - Resoluciones de la clínica (`tbl_invoice_resolutions`, prefijo `irs`): tipo de documento (factura, nota crédito), prefijo, número desde y hasta, vigencia desde y hasta, clave técnica si el proveedor la pide, y si está activa. Una activa por tipo de documento.
    - El número se asigna **al confirmar**, dentro de la transacción del cobro, bajo el bloqueo `RESOLUCION_FACTURACION`, como el siguiente del rango. Si la transacción falla, el número no se gasta: no quedan huecos.
    - Sin resolución vigente o con el rango agotado, el cobro responde 409 y no se confirma. El inicio y la configuración avisan cuando quedan menos del 10 % del rango o menos de 30 días de vigencia.
    - Las notas crédito llevan su propio prefijo y consecutivo.

11. **Emisión por un proveedor tecnológico autorizado, con API** (descartados el software propio y la solución gratuita de la DIAN, ver "Alternativas"):
    - El servidor define un **puerto** (`electronicInvoicing.service.js`) con tres operaciones: emitir factura, emitir nota crédito y consultar el estado; cada proveedor es un **adaptador** (`providers/<proveedor>.adapter.js`) que traduce la venta al formato del proveedor. El proveedor activo se elige por configuración.
    - Un **adaptador simulado** responde como un proveedor (CUFE de prueba, aceptado o rechazado según el caso) para el desarrollo, las pruebas unitarias, el aislamiento y el recorrido e2e. Toda la fase se construye y se prueba con él; el adaptador real se escribe cuando Juan elija el proveedor y haya un ambiente de pruebas (ver "Decisiones que solo toma Juan").
    - El proveedor arma el XML, lo firma, calcula el CUFE o el CUDE, lo valida con la DIAN y **envía al comprador el PDF y el XML por correo**. La app guarda el CUFE o CUDE, el estado, el identificador del proveedor, los mensajes de la DIAN y los enlaces o copias del PDF y el XML que devuelva. La app no genera la representación gráfica de la factura.

12. **Documento electrónico como registro aparte, enviado después del commit** ([`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md): ningún efecto externo dentro de una transacción):
    - `tbl_electronic_documents` (prefijo `edc`, con `cli_id`): tipo (factura o nota crédito), venta o nota de origen, número con prefijo, estado, CUFE o CUDE, intentos, último error y fechas.
    - Estados: `PENDING` (creado en la transacción del cobro) → `ACCEPTED` (validado por la DIAN) | `REJECTED` (la DIAN lo rechazó, con sus mensajes) | `SEND_ERROR` (el proveedor no respondió o falló; se reintenta).
    - Después del commit, el servidor envía el documento y actualiza su estado. **La venta sigue pagada** pase lo que pase con el envío: el dinero ya se recibió y la mercancía ya salió.
    - **Reintento:** botón "Reenviar" en la venta y una tarea programada cada 10 minutos que reenvía los `PENDING` y `SEND_ERROR` de más de 5 minutos (con `node-cron`, dependencia nueva). Cada envío usa una referencia única del documento para que un reintento no emita dos facturas; si el proveedor no la soporta, el adaptador consulta el estado antes de reenviar.
    - **Rechazo:** el Administrador corrige el dato que la DIAN señala (casi siempre del comprador o de la configuración fiscal) y reenvía con el mismo número. INFERIDO: un documento rechazado no existe para la DIAN y su número se puede reusar; se confirma con el proveedor.
    - El inicio muestra los documentos rechazados o con error de envío a quien tiene permiso de reenviarlos.

13. **Nota crédito para devolver o corregir** (`tbl_credit_notes`, prefijo `cnt`, y `tbl_credit_note_lines`, prefijo `cnl`, con `cli_id`):
    - Una venta pagada **no se edita ni se anula**: se corrige con una nota crédito, total o parcial, con el concepto de la DIAN (devolución, anulación, rebaja, ajuste de precio) y un motivo escrito.
    - En el modo electrónico, solo sobre una factura `ACCEPTED`; genera su propio documento electrónico. En el modo interno, la nota es interna con consecutivo `NC`.
    - Por cada línea de producto devuelta, quien registra marca si **vuelve al inventario** (`SALE_RETURN` al lote original) o no (dañado: nada, o una baja aparte).
    - El dinero que se devuelve sale por un medio: en efectivo exige el turno abierto de quien devuelve y entra en su arqueo.
    - Las notas débito quedan fuera: un cobro que faltó se hace con una venta nueva.

14. **Datos fiscales:**
    - **De la clínica** (emisor), en la configuración de facturación: razón social, NIT con dígito de verificación (ya validado), tipo de persona, si es responsable de IVA, responsabilidades fiscales de una lista fija de la DIAN, municipio con código DANE, dirección y correo de facturación.
    - **Del comprador**, solo cuando se factura a un propietario identificado: tipo de documento traducido a los códigos de la DIAN (`CC`, `NIT`, `CE`, `PAS`, `TI`; `OTHER` no se puede facturar a nombre propio), dígito de verificación si es NIT, tipo de persona, **correo** (obligatorio, para recibir la factura) y municipio DANE. La venta pide lo que falte antes de confirmar y lo guarda en el propietario.
    - **Consumidor final** cuando el comprador no pide la factura a su nombre (comprador genérico de la DIAN; el adaptador del proveedor lo traduce).
    - **Municipios DANE:** catálogo global sembrado por migración (unas 1.100 filas), que gestiona la plataforma, como especies y razas ([ADR-0015](0015-multiClinic.md)).

15. **Credenciales del proveedor cifradas:** las credenciales de cada clínica ante el proveedor (token, usuario, contraseña de la API) se guardan **cifradas** en `tbl_billing_settings` con AES-256-GCM (`crypto` de Node, sin dependencia nueva), con la llave en la variable de entorno `BILLING_SECRETS_KEY`, que el aprovisionador de desarrollo genera ([DEC-037](../decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)). Nunca vuelven al cliente: la pantalla solo dice si están cargadas y cuándo se probaron. Quién las carga depende del modelo comercial (pregunta B de Juan); por defecto, el Administrador de la clínica.

16. **Varias clínicas** ([ADR-0015](0015-multiClinic.md), decisión 8): `tbl_services`, `tbl_sales`, `tbl_cash_sessions`, `tbl_invoice_resolutions`, `tbl_electronic_documents`, `tbl_credit_notes` y `tbl_billing_settings` llevan `cli_id NOT NULL`, entran en `CLINIC_SCOPED_MODELS` en la misma migración y sus índices empiezan por `cli_id`. Las líneas, pagos y movimientos de caja heredan la clínica de su padre. Las FK a propietario, mascota, producto, atención y venta son compuestas con `cli_id`. Cada clínica factura con su NIT y su resolución. La suite de aislamiento cubre los endpoints nuevos. La plataforma no ve ventas.

### Decisiones tomadas con Juan

Propuestas como valores por defecto y aprobadas por Juan el 2026-12-23. Incluyen la dependencia `node-cron` (valor 11).

| # | Pregunta | Decisión aprobada | Decisión |
| --- | --- | --- | --- |
| 1 | Dónde vive | Área nueva `billing` (`/api/billing/`); servicios cobrables en `admin/services` | 1, 2 |
| 2 | Precios | Precio final con IVA incluido; IVA 19 %, 5 %, exento o excluido por producto y servicio, definido por el contador de la clínica | 3 |
| 3 | Cuentas abiertas | Sí: la venta se arma abierta durante la atención y se cobra al final | 4 |
| 4 | Crédito y abonos | No: se cobra completo, con uno o varios medios de pago; sin datáfono integrado | 5 |
| 5 | Cobro de lo atendido | Sugerido (consultas y vacunas cerradas de 30 días sin cobrar), no automático; cada atención se cobra una vez | 6 |
| 6 | Caja | Un turno por usuario, base inicial, ingresos y egresos con motivo, cierre con arqueo y diferencia guardada | 7 |
| 7 | Inventario | La venta descuenta al cobrar; la devolución vuelve al lote si se marca; `DISPENSE` solo para entregas sin cobro | 8 |
| 8 | Clínicas no obligadas o sin habilitar | Recibo de caja interno numerado ("no es factura") hasta activar la facturación electrónica | 9 |
| 9 | Tipo de documento electrónico | Siempre factura electrónica de venta, también a consumidor final; sin POS electrónico | 9 |
| 10 | Forma de emitir | Proveedor tecnológico con API detrás de un adaptador; se construye y se prueba con un proveedor simulado | 11 |
| 11 | Si la DIAN o el proveedor fallan | La venta queda pagada; reintento cada 10 minutos (con `node-cron`) y botón "Reenviar"; los rechazos se corrigen y se reenvían | 12 |
| 12 | Corregir una venta | Solo con nota crédito, total o parcial; sin notas débito | 13 |
| 13 | Datos del comprador | Consumidor final por defecto; a nombre del propietario si lo pide, con correo y municipio DANE | 14 |
| 14 | Credenciales | Cifradas en la BD con llave en `.env`; nunca vuelven a la pantalla | 15 |
| 15 | Matriz de permisos | La de "Autorización" (el Veterinario arma cuentas pero no cobra) | — |

### Decisiones que solo toma Juan

No bloquean construir la fase con el proveedor simulado; bloquean la ficha 10.25 (adaptador real) y salir a producción con facturación electrónica.

| # | Pregunta | Qué depende de la respuesta |
| --- | --- | --- |
| A | **Qué proveedor tecnológico** usar. Candidatos con API para evaluar: Factus, Alegra, Siigo, Dataico, Loggro (lo conoces del proyecto de insumos médicos). Hay que comparar precio por documento, ambiente de pruebas, notas crédito por API, envío del correo al comprador y soporte multiempresa | El adaptador real (ficha 10.25) y los campos exactos de la configuración |
| B | **Modelo comercial:** cada clínica contrata y paga su cuenta con el proveedor y pega sus credenciales, o tú tienes una cuenta de integrador o revendedor y la facturación va incluida en tu precio | Quién carga las credenciales (Administrador de la clínica o plataforma) y si la plataforma crea las empresas en el proveedor |
| C | **Costos y cuentas:** abrir la cuenta o el ambiente de pruebas del proveedor y pagar sus planes. Esta sesión no abre cuentas ni contrata nada | Probar contra el ambiente real antes de producción |

### Aclaraciones de la implementación (2026-12-23)

Lo que el código resolvió distinto o con más detalle que el texto de arriba. Ninguna cambia una decisión aprobada.

- **Las líneas de venta y de nota crédito llevan `cli_id`:** así sus FK a la venta, al lote, al servicio y a la atención son compuestas por clínica y quedan en el alcance central (DEC-045).
- **El recibo interno y la nota crédito interna también tienen "resolución":** al primer uso de la caja se crean dos numeraciones internas (`RC` y `NC`, del 1 al 999.999.999) en `tbl_invoice_resolutions`, para que la numeración de todos los documentos siga una sola regla bajo el bloqueo `RESOLUCION_FACTURACION`.
- **Notas crédito en su propio módulo** (`billing/creditNotes`, ruta `/api/billing/creditNotes/create_credit_note`) en lugar de una ruta de ventas: tienen su permiso, su numeración y su documento electrónico.
- **El proveedor simulado se elige por las credenciales:** `{"simulate": "accept"}` acepta, `"reject"` rechaza con mensajes y `"error"` falla como un proveedor caído. Sirve para probar los tres caminos sin cuenta real.
- **El lote de un producto se elige al cobrar** (FEFO, el primero con la cantidad completa y sin vencer) si la línea no trae uno; si ninguno alcanza pero la suma sí, pide dividir la línea. El borrador no reserva stock.
- **La vacuna cobrada no se descuenta dos veces:** una línea de producto ligada a una vacunación cuyo lote es de ese producto queda con `sln_moves_stock = 0` (ya se descontó al cerrar la vacunación).
- **Los datos fiscales se guardan completos en cada guardado** (el formulario envía todos los campos); volver del modo electrónico al interno lo hace la plataforma (queda como deuda la pantalla de la plataforma para hacerlo).
- **Municipios: semilla parcial** de 37 (capitales y área metropolitana de Medellín). La lista DANE completa no se pudo descargar desde la sesión de trabajo; la plataforma agrega los que falten en Administración → Municipios (anotado en la deuda).
- **Pantalla de un turno abierto:** el cierre muestra el efectivo esperado y la diferencia mientras se escribe el conteo; el corte parcial es el mismo PDF del cierre.
- **`runWithoutClinicScope` en `src/cron/`:** la tarea de reintento lista las clínicas con documentos pendientes (única lectura entre clínicas) y trabaja cada una dentro de `runInClinicScope`; el guardián del alcance la admite allí.

## Justificación

- **Un proveedor con API** quita del proyecto el XML UBL, la firma digital, el certificado y la habilitación técnica ante la DIAN, que son un producto en sí mismos y cambian con cada anexo técnico. El adaptador deja cambiar de proveedor sin tocar ventas ni caja, y el simulado deja construir todo antes de elegir.
- **Enviar después del commit** separa lo que la clínica controla (cobrar, entregar) de lo que no (la red, el proveedor, la DIAN). Un fallo externo nunca deja una venta a medias ni un número gastado sin venta.
- **Número asignado en la transacción del cobro** da un consecutivo sin huecos, que es lo que exige la resolución.
- **Recibo interno mientras no hay facturación electrónica** deja usar la caja desde el primer día, también a las clínicas no obligadas, sin esperar el proveedor.
- **Siempre factura, nunca POS** evita una segunda numeración y una regla de tope que cambia cada año con la UVT.
- **Precio con IVA incluido** es como cobra el mostrador; calcular la base por línea mantiene el total igual a la suma de lo impreso (DEC-024).
- **Sugerir en vez de cargar automáticamente** respeta que no todo se cobra (controles gratis, cortesías) sin dejar cosas olvidadas; el `UNIQUE` impide cobrar dos veces.
- **Turno por usuario** responde la pregunta que importa al cerrar: cuánto efectivo debe entregar cada persona.

## Alternativas consideradas

### Software propio habilitado ante la DIAN

Sin costo por documento, pero el proyecto tendría que generar el XML UBL 2.1, firmarlo con un certificado digital de cada clínica, calcular CUFE y CUDE, hablar con el servicio web de la DIAN y pasar el set de pruebas por cada NIT. Se descarta para esta fase; el adaptador no lo impide más adelante.

### Solución gratuita de la DIAN

No tiene API: la factura se escribe a mano en el portal. La app no podría emitirla al cobrar.

### Documento equivalente POS electrónico

Solo hasta 5 UVT, segunda resolución de numeración y sin derecho a deducción para el comprador. Se puede sumar como otro tipo de documento si una clínica lo pide.

### Enviar a la DIAN dentro de la transacción del cobro

La venta esperaría a la red y a la DIAN con bloqueos tomados, y un tiempo de espera revertiría un cobro ya recibido. Contradice `ASYNC_OPERATION`.

### Cargo automático al cerrar cada atención

Nada se olvida, pero obliga a anular cargos de lo que no se cobra y mezcla la historia clínica con el dinero. Se descarta por las sugerencias.

### Una caja por clínica en vez de un turno por usuario

Más simple, pero el cierre no dice cuánto debe entregar cada persona cuando cobran dos. Una clínica de una sola persona no nota la diferencia.

### Cuentas por cobrar desde el inicio

Útil para hospitalización y clientes frecuentes, pero suma saldos por cliente, abonos y cartera. Queda en las brechas.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinics ||--o{ tbl_services : "cli_id"
  tbl_clinics ||--o{ tbl_cash_sessions : "cli_id"
  tbl_cash_sessions ||--o{ tbl_cash_movements : "csh_id"
  tbl_cash_sessions ||--o{ tbl_sale_payments : "csh_id"
  tbl_owners ||--o{ tbl_sales : "(cli_id, own_id) opcional"
  tbl_sales ||--|{ tbl_sale_lines : "sal_id"
  tbl_sales ||--|{ tbl_sale_payments : "sal_id"
  tbl_services ||--o{ tbl_sale_lines : "svc_id"
  tbl_products ||--o{ tbl_sale_lines : "prd_id"
  tbl_clinical_records ||--o| tbl_sale_lines : "clr_id (una vez)"
  tbl_sales ||--o{ tbl_stock_movements : "SALE"
  tbl_invoice_resolutions ||--o{ tbl_sales : "número"
  tbl_sales ||--o| tbl_electronic_documents : "factura"
  tbl_sales ||--o{ tbl_credit_notes : "sal_id"
  tbl_credit_notes ||--|{ tbl_credit_note_lines : "cnt_id"
  tbl_credit_notes ||--o| tbl_electronic_documents : "nota crédito"
  tbl_clinics ||--o| tbl_billing_settings : "cli_id"
```

```mermaid
sequenceDiagram
  participant C as Caja (pantalla)
  participant S as sales.service
  participant DB as MySQL
  participant P as Proveedor (adaptador)
  C->>S: confirmar venta (pagos)
  S->>DB: bloquear TURNO_CAJA → VENTA → PRODUCTO… → RESOLUCION_FACTURACION
  S->>DB: líneas con IVA · pagos · SALE · número · documento PENDING · bitácora
  DB-->>S: commit
  S-->>C: venta pagada, número
  S->>P: emitir factura (después del commit)
  P-->>S: aceptada con CUFE / rechazada / error
  S->>DB: estado del documento
```

## Reglas de negocio

Se proponen como invariantes del dominio (se registran en [`DOMAIN_INVARIANTS`](../invariants/DOMAIN_INVARIANTS.md) al implementar):

- Una venta pagada tiene número, no se edita y la suma de sus pagos, menos el cambio, es su total.
- El total de una venta es la suma de sus líneas; el de cada línea, su base más su IVA.
- Un número de una resolución se usa una sola vez y dentro de su rango y vigencia.
- Una atención clínica se cobra en a lo sumo una línea de venta pagada.
- Un pago o reembolso en efectivo pertenece al turno abierto de quien lo hace; un turno cerrado no recibe movimientos.
- Una nota crédito no devuelve más de lo vendido por línea, sumando las notas anteriores.
- Una venta, sus líneas, pagos, notas y documentos son de la misma clínica.

## Seguridad

- Alcance de clínica por la extensión de Prisma ([DEC-045](../decisiones/DEC-045-alcance-clinica-central.md)); fuera del alcance, 404.
- Importes y cantidades se reciben como texto y se validan antes de entrar en `Prisma.Decimal`.
- Credenciales cifradas con AES-256-GCM, llave fuera de la BD; no salen en respuestas, bitácora ni logs. La bitácora registra "credenciales actualizadas", sin valores.
- El servidor solo llama a la URL base del proveedor configurada en el código del adaptador, nunca a una URL recibida del cliente (SSRF).
- La respuesta del proveedor se guarda recortada y sin las credenciales.

## Autorización

Rango nuevo 500–549 ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md) se amplía al implementar):

| `per_key` | Qué permite | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- | --- |
| `admin.services.view` | Ver servicios cobrables | Sí | Sí | Sí |
| `admin.services.create` / `edit` / `status` | Crear, editar, activar o inactivar servicios | Sí | No | No |
| `billing.sales.view` | Ver ventas, recibos, facturas y su estado | Sí | Sí | Sí |
| `billing.sales.create` | Armar y editar ventas abiertas | Sí | Sí | Sí |
| `billing.sales.confirm` | Cobrar (confirmar con pagos) | Sí | No | Sí |
| `billing.sales.discount` | Aplicar descuentos | Sí | No | No |
| `billing.creditNotes.create` | Notas crédito y reembolsos | Sí | No | No |
| `billing.cash.operate` | Abrir, mover y cerrar el propio turno | Sí | No | Sí |
| `billing.cash.manage` | Ver todos los turnos y cerrar el de otro | Sí | No | No |
| `billing.documents.resend` | Reenviar documentos electrónicos | Sí | No | Sí |
| `billing.settings.view` / `edit` | Datos fiscales, resoluciones y proveedor | Sí | No | No |

## Auditoría

Abrir y cerrar turnos, ingresos y egresos, crear, editar, descartar y confirmar ventas, notas crédito, cambios de resolución, de datos fiscales y de credenciales (sin valores) van a la bitácora en la misma transacción ([ADR-0002](0002-auditoria-trazabilidad.md)). Cada intento de envío al proveedor queda en el documento electrónico (intentos, fecha, último error).

## Validaciones

- Precio, descuento y montos de pago no negativos, con dos decimales; descuento no mayor que el valor de la línea; cantidad mayor que cero con dos decimales.
- Una venta pagada tiene al menos una línea y total mayor que cero.
- Efectivo contado y base no negativos; motivo obligatorio (hasta 300 caracteres) en ingresos, egresos, cierre ajeno, descartes y notas crédito.
- Resolución: prefijo hasta 4 caracteres alfanuméricos, desde ≤ hasta, vigencia desde ≤ hasta; no se solapa con otra activa del mismo tipo.
- Factura a nombre propio: documento distinto de `OTHER`, correo válido y municipio del catálogo.

## Integridad de datos

- FK compuestas con `cli_id` hacia propietario, mascota, producto, servicio, atención, turno y venta.
- `UNIQUE (cli_id, sal_doc_prefix, sal_doc_number)` en ventas pagadas; `UNIQUE (cli_id, edc_type, edc_number)` en documentos electrónicos.
- `UNIQUE` de la atención cobrada en las líneas de ventas pagadas (columna activa, como `own_document_number_active`).
- `UNIQUE (cli_id, use_id, csh_open_key)`: un turno abierto por usuario.
- `CHECK` de estados, medios de pago, tratamientos de IVA, conceptos de nota crédito y signo de `SALE` y `SALE_RETURN`.
- Índices: ventas por `(cli_id, sal_paid_at)` y `(cli_id, own_id)`; documentos por `(cli_id, edc_status)` para los reintentos.

## Transacciones

Catálogo de operaciones críticas ([ADR-0004](0004-integridad-transaccional.md), decisión 12):

| Operación | Bloqueos | Escrituras | Validaciones | Idempotencia |
| --- | --- | --- | --- | --- |
| Abrir turno | `USUARIO` | Turno, bitácora | Sin otro turno abierto del usuario | Clave en el turno |
| Ingreso o egreso | `TURNO_CAJA` | Movimiento de caja, bitácora | Turno abierto y propio; egreso ≤ efectivo esperado | Clave en el movimiento |
| Cerrar turno | `TURNO_CAJA` | Cierre (contado, esperado, diferencia), bitácora | Turno abierto; sin ventas propias a medio confirmar | Precondición de estado + clave |
| Confirmar venta | `TURNO_CAJA` → `VENTA` → `PRODUCTO` de cada línea → `RESOLUCION_FACTURACION` | Totales por línea, pagos, movimientos `SALE`, número, documento `PENDING`, bitácora | Venta abierta; turno abierto; stock; pagos = total; atención sin cobrar; resolución vigente | Precondición de estado + clave |
| Nota crédito | `TURNO_CAJA` (si reembolsa en efectivo) → `VENTA` → `PRODUCTO` → `RESOLUCION_FACTURACION` | Nota, líneas, `SALE_RETURN`, reembolso, documento `PENDING`, bitácora | Factura aceptada (modo electrónico); no devolver más de lo vendido | Clave en la nota |
| Actualizar estado del documento | `VENTA` | Estado, CUFE, intentos, error | Precondición de estado (no pisar `ACCEPTED`) | La propia precondición |

`LOCK_ORDER` propuesto, con tres entidades nuevas:

```text
CLINICA → PROPIETARIO → MASCOTA → CITA → REGISTRO_CLINICO → TURNO_CAJA → VENTA → PRODUCTO → ENTRADA_INVENTARIO → RESOLUCION_FACTURACION → PERFIL → USUARIO → ESPECIE → RAZA → VACUNA
```

El envío al proveedor ocurre fuera de toda transacción y sin bloqueos; solo la actualización de su resultado toma el bloqueo de la venta, por poco tiempo.

## Concurrencia

- Dos cobros simultáneos en la misma clínica: el segundo espera el bloqueo de la resolución y toma el número siguiente; ninguno se repite ni deja hueco.
- Dos cobros del último disponible de un producto: el segundo recibe 409 (bloqueo `PRODUCTO`, ADR-0016).
- Dos pestañas confirmando la misma venta: la segunda encuentra la venta pagada y recibe la respuesta guardada (misma clave) o 409.
- La tarea de reintento y un "Reenviar" manual sobre el mismo documento: la precondición de estado y la referencia única hacen que solo uno emita.
- Se prueba en vivo con envíos simultáneos, como la agenda y el inventario.

## Fuente de verdad

- **La venta pagada y sus líneas** para lo vendido, sus totales y su número.
- **Los pagos y movimientos de caja** para el efectivo; el esperado del turno se calcula, el contado lo escribe una persona.
- **Los movimientos de inventario** para el stock (ADR-0016).
- **El proveedor y la DIAN** para la validez fiscal; el documento electrónico guarda una copia de su respuesta.

## Inmutabilidad

Ventas pagadas, sus líneas y pagos, turnos cerrados, movimientos de caja, notas crédito y documentos aceptados no se editan ni se borran. Una resolución usada no se elimina: se inactiva.

## Consecuencias

### Positivas

- La clínica cobra, cuadra la caja de cada persona y factura desde la misma app, con el inventario al día.
- Nada atendido se queda sin cobrar por olvido y nada se cobra dos veces.
- Cambiar de proveedor es escribir un adaptador.

### Negativas

- Primera integración externa del proyecto: hay que vigilar el estado de los envíos y mantener el adaptador cuando el proveedor cambie su API.
- `node-cron` y la carpeta `server/src/cron/` se estrenan aquí.
- Datos fiscales nuevos que las clínicas tienen que completar antes de facturar.
- La fase es grande (unas 32 fichas).

## Riesgos

- **Tributario:** tarifas de IVA, obligación de facturar y uso del recibo interno los define el contador de cada clínica; la app no da asesoría tributaria. Se dice en la pantalla de configuración.
- **Proveedor:** caídas, cambios de API o de precio. Mitigación: reintentos, estado visible, adaptador aislado.
- **Plazos de la DIAN:** la factura debe entregarse al comprador al momento de la venta; un envío que falla por horas puede exigir el procedimiento de contingencia de la DIAN. INFERIDO; se confirma con el proveedor elegido.
- **Reuso del número tras un rechazo:** INFERIDO; se confirma con el proveedor (decisión 12).
- **Llave de cifrado:** perder `BILLING_SECRETS_KEY` obliga a cargar de nuevo las credenciales; filtrarla expone las de todas las clínicas. Va en el `.env` del servidor, fuera del repositorio, con copia de respaldo del administrador del servidor.

## Impacto técnico

### Frontend

Grupo de menú "Caja" con Caja (turno: abrir, ingresos y egresos, cerrar con arqueo, PDF del cierre), Ventas (lista con estado del documento, nueva venta con comprador, sugerencias, líneas y pagos, detalle con factura, reenvío y nota crédito) y Facturación (datos fiscales, resoluciones, proveedor). Servicios en Catálogos. Botón "Cobrar" en la ficha de la mascota y en la cita atendida. Campo de IVA en el producto. Indicadores en el inicio: ventas del día, documentos rechazados y resolución por vencer. Móvil primero ([DEC-040](../decisiones/DEC-040-movil-primero.md)).

### Backend

Módulos `admin/services`, `billing/cashSessions`, `billing/sales`, `billing/electronicDocuments` y `billing/billingSettings`; reglas puras en `salesTerms.js` y `cashSessionsTerms.js`; `common/utils/money.utils.js` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)); `common/utils/secrets.utils.js` (cifrado); puerto `electronicInvoicing.service.js` con `providers/simulated.adapter.js`; `server/src/cron/` con el job de reintento. El inventario expone funciones con `tx` para `SALE` y `SALE_RETURN` ([`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md), regla 2). `TURNO_CAJA`, `VENTA` y `RESOLUCION_FACTURACION` en `LOCKABLE` y `LOCK_ORDER`; siete modelos nuevos en `CLINIC_SCOPED_MODELS`.

### Base de datos

Migraciones: catálogo de municipios DANE; datos fiscales en `tbl_clinics` y `tbl_owners`; `prd_vat_treatment` en `tbl_products`; `tbl_services`; `tbl_cash_sessions` y `tbl_cash_movements`; `tbl_sales`, `tbl_sale_lines` y `tbl_sale_payments`; `SALE` y `SALE_RETURN` en el `CHECK` de movimientos; `tbl_invoice_resolutions`, `tbl_electronic_documents`, `tbl_credit_notes`, `tbl_credit_note_lines` y `tbl_billing_settings`; páginas y permisos 500–549. Sin migración de datos: los productos existentes quedan con IVA 19 % y las clínicas en modo interno.

### Infraestructura

- Dependencia nueva `node-cron` (requiere aprobación, [`CI_STANDARD`](../standards/CI_STANDARD.md)).
- Variables nuevas: `BILLING_SECRETS_KEY` (generada en desarrollo), `CRON_BILLING_RETRY` (horario del reintento) y las del proveedor elegido (URL de pruebas o producción).
- Salida HTTPS del servidor hacia el proveedor.
- Primera integración externa: se registra en [`ARCHITECTURE`](../ARCHITECTURE.md) al implementarla.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Servicios cobrables | No existen | Catálogo por clínica con precio e IVA | Todo |
| Ventas y cobros | No existen | Venta abierta → pagada, varios medios de pago | Todo |
| Caja | No existe | Turno por usuario con arqueo | Todo |
| Factura | No existe | Recibo interno o factura electrónica por proveedor | Todo, más elegir proveedor |
| Inventario | Entrega manual `DISPENSE` | La venta descuenta; la nota crédito devuelve | Dos tipos de movimiento |
| Dinero | Precios sin IVA, sin `money.utils.js` | IVA por línea con una sola regla de redondeo | `money.utils.js` |
| Datos fiscales | NIT y ciudad en texto | Régimen, responsabilidades, municipio DANE | Columnas y catálogo |

## Brechas identificadas

- Cuentas por cobrar, abonos y estado de cuenta del propietario (hospitalización, clientes frecuentes).
- Documento equivalente POS electrónico.
- Notas débito.
- Datáfono integrado y pagos en línea (enlace de pago).
- Retenciones, ICA, impuesto al consumo.
- Valor del inventario, costo de lo vendido y margen.
- Reportes exportables (ventas, IVA por período, cierres) a Excel ([DEC-027](../decisiones/DEC-027-reportes-listados.md)).
- Paquetes y planes de salud (precio por combo de servicios).
- Software propio habilitado ante la DIAN, si el costo por documento lo justifica.
- Contabilidad y exportación a un software contable.

## Plan de implementación

Fase 10 de [`docs/plan-v1.md`](../../docs/plan-v1.md), con 32 fichas (la 10.25, adaptador real, queda para cuando Juan elija el proveedor). Reporte en [`0017-billing/2026-12-23-alta/`](0017-billing/2026-12-23-alta/01-implementacion.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-23 | Alta: servicios, municipios, configuración de facturación, turnos de caja, ventas con varios medios de pago, notas crédito, recibo en PDF, factura electrónica con proveedor simulado y reintento programado | [`0017-billing/2026-12-23-alta/`](0017-billing/2026-12-23-alta/01-implementacion.md) | Terminado (salvo el adaptador real) |

## ADR relacionados

[ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0003](0003-autorizacion-permisos.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0007](0007-owners.md), [ADR-0009](0009-clinicalRecords.md), [ADR-0011](0011-vaccinations.md), [ADR-0015](0015-multiClinic.md), [ADR-0016](0016-inventory.md).

## Referencias

- [DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md), [DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md), [DEC-027](../decisiones/DEC-027-reportes-listados.md), [DEC-037](../decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md), [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md), [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md), [DEC-047](../decisiones/DEC-047-area-inventory.md), [`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md), [`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md).
- DIAN, Resolución 000165 de 2023 (sistema de facturación y anexo técnico 1.9): https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0165_2023.htm
- DIAN, Resolución 000238 de 2025 (UVT 2026, $52.374): https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0238_2025.htm
- DIAN, proveedores tecnológicos autorizados: https://micrositios.dian.gov.co/sistema-de-facturacion-electronica/proveedores-tecnologicos/
- Límite de 5 UVT del documento POS: https://actualicese.com/dian-facturadores-electronicos-solo-podran-expedir-tiquetes-pos-por-montos-que-no-superen-las-5-uvt/
