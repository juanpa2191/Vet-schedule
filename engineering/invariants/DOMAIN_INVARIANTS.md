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

Las de estructura se listan además en `database/migrations/README.md` con la migración que las declara y se comprueban con el script de verificación de invariantes.
