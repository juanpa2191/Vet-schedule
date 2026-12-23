# Invariantes de dominio

> Plantilla. Se llena con las reglas del negocio que salen de los ADR del dominio. Sugerencia de IDs: `I1`, `I2`… para las de saldo y estructura del núcleo, `DOM-NN` para las demás.

| ID | Invariante | Estado | Mecanismo | Fuente |
| --- | --- | --- | --- | --- |
| DOM-01 | Una mascota y su propietario son de la misma clínica | VIGENTE (2026-12-19) | FK compuesta `(cli_id, own_id)` | ADR-0008 |
| DOM-02 | Un registro clínico cerrado solo cambia con una corrección que tiene motivo | VIGENTE para la consulta (2026-12-19); vacunación y fórmula, con sus ADR | Guarda en el service bajo bloqueo + fila de historial con el id de operación de la bitácora; conciliación | ADR-0009 |
| DOM-03 | Ningún registro clínico se borra | VIGENTE (2026-12-19; `ck_clinical_records_never_deleted`) | Sin endpoint de eliminación; anulación con motivo | ADR-0009 |
| DOM-04 | Todo propietario activo tiene un consentimiento de datos registrado | VIGENTE (2026-12-19; la conciliación aún no existe) | Alta de propietario y consentimiento en la misma transacción; conciliación | ADR-0007 |
| DOM-05 | Cerrado ⇔ fecha y autor de cierre; anulado ⇔ fecha, autor y motivo de anulación | VIGENTE (2026-12-19) | `CHECK` | ADR-0009 |
| DOM-06 | Un veterinario no tiene dos citas activas que se crucen | VIGENTE (2026-12-19; probado con 5 agendamientos simultáneos: 1 creado; la conciliación aún no existe) | Bloqueo del veterinario + revalidación al agendar; conciliación | ADR-0013 |
| DOM-07 | Especie del catálogo o en texto (uno solo), y la raza es de esa especie | VIGENTE (2026-12-19) | `CHECK` + FK compuesta `(spe_id, bre_id)` | ADR-0006, ADR-0008 |
| DOM-08 | Cada registro clínico base tiene exactamente un registro de su tipo | PARCIAL (FK `(clr_id, clr_type)` en consulta, vacunación y fórmula, y creación en una transacción; falta la conciliación) | Creación en una transacción; conciliación | ADR-0009 |
| DOM-09 | Quien cierra un registro clínico es su veterinario responsable y tiene tarjeta profesional | VIGENTE (2026-12-19; cierre de consulta, vacunación y fórmula; la fórmula exige además firma cargada) | Guarda en el service bajo bloqueo | ADR-0009 |
| DOM-10 | Una mascota fallecida no recibe registros ni citas posteriores a su fallecimiento | VIGENTE (2026-12-19; registros en `createClinicalRecord` y citas en la agenda, bajo el bloqueo de la mascota) | Bloqueo de la mascota + guarda | ADR-0008 |
| DOM-11 | El número de historia es único por clínica | VIGENTE (2026-12-19) | `UNIQUE (cli_id, pet_record_number)` | ADR-0008 |
| DOM-12 | Un usuario de una clínica nunca lee ni escribe datos de otra | VIGENTE (2026-12-22) | Extensión de Prisma por clínica (DEC-045), FK compuestas entre raíces, suite `test/isolation/` en el CI | ADR-0015 |
| DOM-13 | Un usuario y su perfil son de la misma clínica; el perfil Administrador de cada clínica no se elimina ni se desactiva | VIGENTE (2026-12-22) | FK `(cli_id, pro_id)` (`tbl_users_profile`) + guarda en `security/profiles` | ADR-0015 |
| DOM-14 | Los usuarios de una clínica suspendida no entran ni conservan sesión | VIGENTE (2026-12-22) | `verifyToken` y el login exigen la clínica activa; suspender borra sus sesiones | ADR-0015 |
| DOM-15 | El stock de un lote (suma de sus movimientos) nunca queda negativo | VIGENTE (2026-12-23; probado con 5 salidas simultáneas sobre 3 disponibles: 3 aceptadas, 2 rechazadas) | Bloqueo `PRODUCTO` + recálculo antes de cada salida, baja o anulación de entrada; sin columna de saldo | ADR-0016 |
| DOM-16 | Un movimiento de inventario no se edita ni se borra: un error se compensa con otro movimiento | VIGENTE (2026-12-23) | Sin endpoints de edición ni eliminación; `ck_stock_movements_sign` amarra el signo al tipo | ADR-0016 |
| DOM-17 | Producto, lote, entrada, movimiento y registro clínico de un movimiento son de la misma clínica | VIGENTE (2026-12-23) | FK compuestas `(cli_id, prd_id)`, `(prd_id, plt_id)`, `(cli_id, sen_id)`, `(cli_id, clr_id)`; alcance de clínica (DEC-045) | ADR-0016 |
| DOM-18 | Un lote vencido solo sale por baja; un producto no se elimina | VIGENTE (2026-12-23) | Guarda en el service con la fecha de la clínica; `ck_products_never_deleted` | ADR-0016 |
| DOM-19 | Una vacunación cerrada con lote del inventario tiene exactamente una dosis descontada de ese lote | VIGENTE (2026-12-23; la conciliación aún no existe) | Cierre, anulación y corrección escriben `VACCINATION` / `VACCINATION_VOID` en la misma transacción | ADR-0016, ADR-0011 |
| DOM-20 | Una venta pagada no cambia: sus líneas, totales, pagos y número quedan como se cobraron; se corrige con una nota crédito | VIGENTE (2026-12-23) | Editar y descartar exigen el estado `OPEN` bajo el bloqueo `VENTA`; `ck_sales_paid` exige los datos del cobro | ADR-0017 |
| DOM-21 | El número de un documento (recibo, factura, nota crédito) no se repite en la clínica y sale del rango de su resolución vigente | VIGENTE (2026-12-23; 4 cobros simultáneos: números distintos y consecutivos) | Bloqueo `RESOLUCION_FACTURACION` en la transacción que emite; `uq_sales_clinic_number`, `uq_credit_notes_clinic_number` | ADR-0017 |
| DOM-22 | Los pagos de una venta suman al menos su total; lo que no es efectivo no supera el total; el cambio sale del efectivo | VIGENTE (2026-12-23) | `checkPayments` bajo el bloqueo de la venta; `ck_sales_amounts` | ADR-0017 |
| DOM-23 | Lo acreditado en notas crédito de una línea nunca supera lo cobrado en ella | VIGENTE (2026-12-23) | `creditLine` con lo acreditado antes, bajo el bloqueo `VENTA` | ADR-0017 |
| DOM-24 | Una atención (consulta o vacunación) se cobra una sola vez | VIGENTE (2026-12-23) | `uq_sale_lines_charged_attention` y revisión bajo el bloqueo al cobrar | ADR-0017 |
| DOM-25 | Un turno de caja abierto por usuario y clínica; el efectivo esperado es base + efectivo cobrado − cambio + ingresos − egresos − devoluciones en efectivo | VIGENTE (2026-12-23) | `uq_cash_sessions_open_user`; cálculo único `expectedCash`; cobrar y devolver en efectivo bloquean `TURNO_CAJA` | ADR-0017 |
| DOM-26 | Una factura o nota crédito electrónica se envía al proveedor solo después del commit, y un documento aceptado no se vuelve a enviar ni cambia de estado | VIGENTE (2026-12-23) | `dispatchDocument` fuera de la transacción del cobro; reclamo con el bloqueo `VENTA` y precondición de estado | ADR-0017 |

Las de estructura se listan además en `database/migrations/README.md` con la migración que las declara y se comprueban con el script de verificación de invariantes.
