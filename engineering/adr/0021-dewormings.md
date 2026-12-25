# ADR-0021: Desparasitación

## Estado

`Aceptado` el 2026-12-25: Juan aprobó los valores de "Decisiones tomadas con Juan" tal cual ("Aprobar así", 2026-12-25). Cambia el valor por defecto de la fase 6 ("desparasitación fuera de la v1", [plan](../../docs/plan-v1.md), decisión 6). Implementado en la fase 12, bloque A, el 2026-12-25.

## Fecha

2026-12-25

## Contexto

Juan pidió armar la fase 12 ("Arma la fase 12", 2026-12-25), que incluye la desparasitación. Es, con la vacunación, lo que más se registra en una clínica de pequeños animales y lo que el propietario más olvida: la desparasitación interna se repite cada 3 meses y la externa (pulgas y garrapatas) cada mes. El plan la dejó fuera de la v1 por defecto en la fase 6 porque "es un subtipo con la forma de la vacunación"; ahora entra con esa misma forma.

**Fuera de este ADR:** catálogo de antiparasitarios con su dosis por kilo, cálculo de la dosis por peso, esquemas de desparasitación por edad (cachorros), y venta del antiparasitario al propietario para que lo aplique en casa (eso es una venta de producto, [ADR-0017](0017-billing.md)).

## Problema

1. Qué datos guarda una desparasitación y quién la registra y la firma.
2. Cómo se sugiere la próxima fecha.
3. Cómo se conecta con lo que ya existe: inventario, recordatorios, caja, agenda y carnet.

## Estado actual

**CONFIRMADO** en el código el 2026-12-25 (`main` en `f54163f`):

- `tbl_clinical_records.clr_type` admite `CONSULTATION`, `VACCINATION` y `PRESCRIPTION` (`ck_clinical_records_type`); cada subtipo tiene su tabla con FK compuesta `(clr_id, clr_type)` (DOM-08, [ADR-0009](0009-clinicalRecords.md)).
- La vacunación ([ADR-0011](0011-vaccinations.md)): el Auxiliar registra en abierto nombrando al veterinario y el veterinario cierra; la próxima dosis la sugiere el servidor y es editable; con lote del inventario (`plt_id`), cerrar descuenta una dosis con un movimiento `VACCINATION` y anular la devuelve con `VACCINATION_VOID`, bajo `REGISTRO_CLINICO → PRODUCTO` ([ADR-0016](0016-inventory.md)).
- `tbl_stock_movements.smv_quantity` es `decimal(12,2)`: admite media tableta.
- Los recordatorios tienen los tipos `APPOINTMENT` y `VACCINE_DUE` (`ck_reminders_type`), este último 7 días antes de la próxima dosis ([ADR-0018](0018-reminders.md)).
- La caja sugiere cobrar las atenciones cerradas de tipo `CONSULTATION` y `VACCINATION` (`CHARGEABLE_RECORD_TYPES`, `ck_services_attention`) ([ADR-0017](0017-billing.md)).
- La cita tiene los tipos `CONSULTATION`, `CONTROL` y `VACCINATION`; atenderla crea la consulta o la vacunación ligada ([ADR-0013](0013-appointments.md)).
- Los permisos 260–269 están libres.

## Decisión

1. **Módulo nuevo `clinical/dewormings`**, subtipo `DEWORMING`, con la forma de `clinical/vaccinations`. Tabla `tbl_dewormings` (prefijo `dwm`), clave `clr_id`, FK compuesta `(clr_id, clr_type)`. Rango de permisos **260–269**. Sin página propia: se registra desde la ficha de la mascota y desde la cita, como la vacuna.

2. **Campos:**
   - **Tipo:** `INTERNAL` (interna), `EXTERNAL` (externa) o `BOTH` (las dos, un producto que cubre ambas).
   - **Producto:** del inventario (un producto de tipo medicamento de la clínica, con su lote) o escrito a mano (`dwm_product_other`, para lo que la clínica no maneja en inventario o lo que el propietario trajo).
   - **Cantidad usada** (en la unidad del producto, con hasta 2 decimales: 0,5 tableta, 1 pipeta), solo si el producto es del inventario.
   - **Dosis indicada** en texto corto (por ejemplo "1 tableta de 10–20 kg"), **vía** (`ORAL`, `TOPICAL`, `INJECTABLE`, `OTHER`), **peso** de la mascota ese día (kg, opcional), **próxima fecha** y observaciones.

3. **Próxima fecha sugerida por el servidor y editable**, como la próxima dosis de la vacuna: fecha de atención + **90 días** si es interna, **30 días** si es externa, y el menor de los dos si es de ambos tipos. Los dos números son de la clínica (`cli_deworm_internal_days`, `cli_deworm_external_days`, de 7 a 365) y se editan en Datos de la clínica. El veterinario cambia la fecha cuando el producto o el paciente piden otra cosa; se guarda lo que él decide.

4. **Mismo flujo que la vacunación:** el Auxiliar la registra en abierto nombrando al veterinario responsable y el veterinario la cierra; si quien registra es el veterinario responsable, guarda y cierra en un paso. Corrige solo el veterinario responsable, con motivo; anula quien anula registros ([ADR-0009](0009-clinicalRecords.md)).

5. **Inventario:** con producto del inventario, el lote es obligatorio y **cerrar descuenta la cantidad usada** con un movimiento nuevo `DEWORMING` (negativo); anular la desparasitación cerrada la devuelve con `DEWORMING_VOID`. Sin existencias suficientes, 409 ("El lote … tiene 0,5 tabletas; registraste 1"). Bloqueo `REGISTRO_CLINICO → PRODUCTO`, como la vacuna. El lote vencido se rechaza.

6. **Recordatorio de la próxima desparasitación:** tipo nuevo `DEWORMING_DUE` con la misma regla que `VACCINE_DUE` (desparasitación cerrada, los días antes que la clínica ya configuró para las vacunas, no sale si ya hay una desparasitación cerrada posterior del mismo tipo para la mascota). Mismo canal simulado, texto fijo sin datos clínicos ("A Luna le toca la desparasitación el …").

7. **Caja:** `DEWORMING` entra en las atenciones cobrables; un servicio puede ligarse a la desparasitación y la venta la sugiere al cerrarla, como la vacuna.

8. **Agenda:** tipo de cita nuevo `DEWORMING`; atenderla crea la desparasitación ligada.

9. **Ficha de la mascota:** sección "Desparasitaciones" junto a las vacunas, con la última de cada tipo y la próxima fecha. El carnet en PDF las incluye ([propuesta del carnet](0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md)).

10. **Varias clínicas:** `tbl_dewormings` hereda la clínica del registro; el producto y el lote se validan contra la clínica de la sesión. La suite de aislamiento cubre los endpoints nuevos.

### Decisiones tomadas con Juan

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Tipos | Interna, externa o las dos | 2 |
| 2 | Producto | Del inventario (con lote, descuenta al cerrar) o escrito | 2, 5 |
| 3 | Próxima fecha | Interna +90 días, externa +30, editable; los días los ajusta la clínica | 3 |
| 4 | Quién registra y cierra | Como la vacuna: el Auxiliar registra, el veterinario cierra | 4 |
| 5 | Recordatorio | Sí, como el de la vacuna | 6 |
| 6 | Cobro y agenda | Atención cobrable y tipo de cita nuevos | 7, 8 |

## Justificación

- Copiar la forma de la vacunación reutiliza el flujo, el descuento del inventario y el recordatorio que ya están probados.
- La fecha editable respeta que cada antiparasitario dura distinto (hay productos de 1, 3 y 6 meses) sin construir un catálogo de dosis.
- La cantidad con decimales evita inventar una unidad "media tableta".

## Alternativas consideradas

### Registrar la desparasitación como una vacuna más

Cero código nuevo, pero mezcla dos carnets distintos, no distingue interna de externa, descuenta siempre una dosis entera y el recordatorio diría "vacuna".

### Catálogo de antiparasitarios con dosis por kilo

Calcula la dosis sola, pero cada clínica mantiene un catálogo más y una dosis mal cargada se aplica sin pensar. Queda en las brechas; el producto del inventario ya identifica qué se usó.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinical_records ||--o| tbl_dewormings : "(clr_id, clr_type = DEWORMING)"
  tbl_product_lots |o--o{ tbl_dewormings : "plt_id"
  tbl_dewormings ||--o{ tbl_stock_movements : "DEWORMING / DEWORMING_VOID"
```

## Reglas de negocio

- Con producto del inventario hay lote de ese producto y cantidad mayor que cero; sin él, hay nombre escrito y no hay lote ni cantidad (DOM-32, nueva).
- Cerrar una desparasitación con lote descuenta exactamente la cantidad usada, una sola vez; anularla la devuelve una sola vez (amplía DOM-15 a DOM-19 del inventario).
- La próxima fecha es posterior a la fecha de atención.

## Seguridad

Sin datos nuevos del propietario; el recordatorio no lleva el nombre del producto.

## Autorización

Rango 260–269, con la misma matriz que la vacunación (`0022_seed_vaccinations_prescriptions_permissions.sql`): el Administrador y el Veterinario tienen todos; el Auxiliar ve y registra. Cerrar y corregir, además del permiso, exigen ser el veterinario responsable con tarjeta profesional (lo valida el service, como en la vacuna).

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.dewormings.view` (260) | Sí | Sí | Sí |
| `clinical.dewormings.create` (261: registrar en abierto) | Sí | Sí | Sí |
| `clinical.dewormings.edit` (262: editar abierta) | Sí | Sí | No |
| `clinical.dewormings.close` (263: solo el responsable) | Sí | Sí | No |
| `clinical.dewormings.correct` (264: solo el responsable) | Sí | Sí | No |

## Auditoría

Historial del registro (crear, cerrar, corregir, anular) y bitácora, como todo registro clínico; el movimiento de inventario guarda el registro de origen.

## Validaciones

Tipo y vía de la lista; producto del inventario de tipo medicamento y activo, o nombre de 2 a 150 caracteres; cantidad de 0,01 a 999 con 2 decimales; dosis de hasta 120 caracteres; peso de 0,01 a 150 kg; próxima fecha posterior a la atención y a menos de 2 años.

## Integridad de datos

`CHECK` de tipo y de vía; `CHECK` "producto del inventario ⇔ lote y cantidad; si no, nombre escrito"; `CHECK` de `clr_type = 'DEWORMING'`; `DEWORMING` en `ck_clinical_records_type` y en `ck_services_attention`; `DEWORMING` y `DEWORMING_VOID` en `ck_stock_movements_type` (con su signo); `DEWORMING` en `ck_appointments_type`; `DEWORMING_DUE` en `ck_reminders_type`.

## Transacciones

Crear y editar abierta: bloqueo de la `MASCOTA` y del registro, como la vacuna. Cerrar: `REGISTRO_CLINICO → PRODUCTO`, descuento y estado en la misma transacción. Anular cerrada: igual, con la devolución.

## Concurrencia

Dos cierres que usan el mismo lote se serializan por el `PRODUCTO`; el stock nunca queda negativo (probado igual que la vacuna: cierres simultáneos sobre poco stock).

## Fuente de verdad

El stock sale de los movimientos ([ADR-0016](0016-inventory.md)); la próxima fecha es la que guardó el veterinario.

## Inmutabilidad

Cerrada, solo se corrige con motivo; anulada, queda como evidencia.

## Consecuencias

### Positivas

- La clínica registra lo segundo que más hace, con recordatorio y descuento del inventario.

### Negativas

- Un subtipo más que tocan la caja, la agenda, los recordatorios y el carnet.

## Riesgos

- Una cantidad mal escrita descuenta de más; se mitiga mostrando el stock del lote al registrar y con la anulación que devuelve.

## Impacto técnico

### Frontend

Diálogo de desparasitación (copia del de vacunación con tipo, producto o nombre, cantidad, dosis, vía, peso y próxima fecha); sección en la ficha; días de desparasitación en Datos de la clínica; tipo nuevo en la cita y en los servicios.

### Backend

Módulo `clinical/dewormings`; `DEWORMING` en las funciones de crear y de transición de `clinicalRecords`; movimientos nuevos en `inventory/stockMovements`; tipo nuevo en `clinical/reminders`, `billing/sales` y `clinical/appointments`.

### Base de datos

`tbl_dewormings`; dos columnas en `tbl_clinics`; amplía cinco `CHECK`; permisos 260–264; prefijo `dwm` en DEC-043.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Desparasitación | No existe | Subtipo con inventario, recordatorio, cobro y cita | Todo |

## Brechas identificadas

Catálogo de antiparasitarios con dosis por kilo; esquemas por edad; aplicación en casa con recordatorio.

## Plan de implementación

Fase 12, bloque A, en [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-25 | Alta: subtipo desparasitación con inventario, recordatorio, cobro, cita y días por clínica (fase 12, bloque A) | [`0021-dewormings/2026-12-25-alta/`](0021-dewormings/2026-12-25-alta/01-implementacion.md) | Terminado |

## ADR relacionados

[ADR-0011](0011-vaccinations.md) (la forma que copia), [ADR-0009](0009-clinicalRecords.md), [ADR-0016](0016-inventory.md), [ADR-0017](0017-billing.md), [ADR-0018](0018-reminders.md), [ADR-0013](0013-appointments.md), [ADR-0020](0020-attachments.md).

## Referencias

DOM-08, DOM-15 a DOM-19.
