# DEC-043 — Nombres, prefijos, bloqueos y rangos de permisos del dominio veterinario

**Fecha:** 2026-12-19 · **Tipo:** Obligatoria (aprobada el 2026-12-19; en uso desde ADR-0005) · **ADR:** [0005](../adr/0005-clinicSettings.md) a [0014](../adr/0014-domainIds.md)

## Contexto

[DEC-017](DEC-017-areas-idioma-nombres.md) pide fijar módulo, tabla, prefijo y entidad de bloqueo antes de construir, y [DEC-010](DEC-010-nombres-tablas-columnas.md) pide un prefijo de tres letras libre por tabla. Prefijos ya usados por la plantilla (verificado en `bdtemplate.sql`): `aud`, `lat`, `pag`, `per`, `pro`, `ses`, `sta`, `use`, `usp`.

El documento de alcance usaba nombres en español e ids UUID. Aquí los nombres pasan a las convenciones de la plantilla (en inglés, con el prefijo de la tabla) y los ids se quedan en UUID, como pidió Juan el 2026-12-19 ([ADR-0014](../adr/0014-domainIds.md)).

## Decisión

### Tablas

Todas con clave primaria `<pre>_id char(36)`, UUID versión 7 generado por `newId()` en el servidor; el id viaja en la API como texto ([ADR-0014](../adr/0014-domainIds.md)). Las tablas base de la plantilla también usan UUID ([DEC-044](DEC-044-uuid-todas-las-tablas.md)), así que toda FK, autoría y `use_id_vet` incluidas, es `char(36)`.

| Módulo | Tabla | Prefijo | Id en la API | Entidad de bloqueo | ADR |
| --- | --- | --- | --- | --- | --- |
| `admin/clinicSettings` | `tbl_clinics` | `cli` | `cliId` | `CLINICA` | 0005 |
| `security/users` (amplía) | `tbl_user_signatures` | `usg` | — | (la del usuario) | 0005 |
| `admin/species` | `tbl_species` | `spe` | `speId` | `ESPECIE` | 0006 |
| `admin/breeds` | `tbl_breeds` | `bre` | `breId` | `RAZA` | 0006 |
| `admin/vaccines` | `tbl_vaccines` | `vcn` | `vcnId` | `VACUNA` | 0006 |
| `clinical/owners` | `tbl_owners` | `own` | `ownId` | `PROPIETARIO` | 0007 |
| `clinical/owners` | `tbl_data_consents` | `dco` | `dcoId` | (la del propietario) | 0007 |
| `clinical/pets` | `tbl_pets` | `pet` | `petId` | `MASCOTA` | 0008 |
| `clinical/clinicalRecords` | `tbl_clinical_records` | `clr` | `clrId` | `REGISTRO_CLINICO` | 0009 |
| `clinical/clinicalRecords` | `tbl_clinical_record_history` | `crh` | — | (la del registro) | 0009 |
| `clinical/consultations` | `tbl_consultations` | `con` | `clrId` | (la del registro) | 0010 |
| `clinical/consultations` | `tbl_consultation_exams` | `cex` | — | (la del registro) | 0010 |
| `clinical/vaccinations` | `tbl_vaccinations` | `vac` | `clrId` | (la del registro) | 0011 |
| `clinical/dewormings` | `tbl_dewormings` | `dwm` | `clrId` | (la del registro) | 0021 |
| `clinical/attachments` | `tbl_attachments` | `att` | `attId` | (el del registro o la mascota) | 0020 |
| `clinical/prescriptions` | `tbl_prescriptions` | `prs` | `clrId` | (la del registro) | 0012 |
| `clinical/prescriptions` | `tbl_prescription_items` | `pri` | — | (la del registro) | 0012 |
| `clinical/appointments` | `tbl_appointments` | `apt` | `aptId` | `CITA` | 0013 |
| `clinical/appointments` | `tbl_appointment_history` | `aph` | — | (la de la cita) | 0013 |
| `inventory/products` | `tbl_products` | `prd` | `prdId` | `PRODUCTO` | 0016 |
| `inventory/products` | `tbl_product_lots` | `plt` | `pltId` | (la del producto) | 0016 |
| `inventory/stockMovements` | `tbl_stock_entries` | `sen` | `senId` | `ENTRADA_INVENTARIO` | 0016 |
| `inventory/stockMovements` | `tbl_stock_movements` | `smv` | `smvId` | (la del producto) | 0016 |
| `admin/services` | `tbl_services` | `svc` | `svcId` | `SERVICIO` | 0017 |
| `admin/municipalities` | `tbl_municipalities` | `mun` | `munId` | `MUNICIPIO` | 0017 |
| `billing/billingSettings` | `tbl_billing_settings` | `bst` | — | (de la clínica) | 0017 |
| `billing/billingSettings` | `tbl_invoice_resolutions` | `irs` | `irsId` | `RESOLUCION_FACTURACION` | 0017 |
| `billing/cashSessions` | `tbl_cash_sessions` | `csh` | `cshId` | `TURNO_CAJA` | 0017 |
| `billing/cashSessions` | `tbl_cash_movements` | `cmv` | `cmvId` | (la del turno) | 0017 |
| `billing/sales` | `tbl_sales` | `sal` | `salId` | `VENTA` | 0017 |
| `billing/sales` | `tbl_sale_lines` | `sln` | `slnId` | (la de la venta) | 0017 |
| `billing/sales` | `tbl_sale_payments` | `spy` | — | (la de la venta) | 0017 |
| `billing/creditNotes` | `tbl_credit_notes` | `cnt` | `cntId` | (la de la venta) | 0017 |
| `billing/creditNotes` | `tbl_credit_note_lines` | `cnl` | — | (la de la venta) | 0017 |
| `billing/electronicDocuments` | `tbl_electronic_documents` | `edc` | `edcId` | (la de la venta) | 0017 |
| `clinical/reminders` | `tbl_reminder_settings` | `rst` | — | `CLINICA` | 0018 |
| `clinical/reminders` | `tbl_reminders` | `rem` | `remId` | (sin bloqueo: `UNIQUE` y actualización condicionada a `PENDING`) | 0018 |
| `clinical/schedules` | `tbl_clinic_hours` | `chr` | — | `CLINICA` | 0019 |
| `clinical/schedules` | `tbl_clinic_closures` | `ccl` | `cclId` | (sin bloqueo: alta y borrado lógico) | 0019 |
| `clinical/schedules` | `tbl_vet_hours` | `vhr` | — | `USUARIO` (el del veterinario) | 0019 |
| `clinical/schedules` | `tbl_vet_absences` | `vab` | `vabId` | `USUARIO` (el del veterinario) | 0019 |
| `clinical/conversations` | `tbl_whatsapp_accounts` | `wac` | — | `CLINICA` (conectar y desconectar) | 0023 |
| `clinical/conversations` | `tbl_conversations` | `cnv` | `cnvId` | (sin bloqueo: `UNIQUE` y actualizaciones condicionadas) | 0023 |
| `clinical/conversations` | `tbl_conversation_messages` | `cms` | `cmsId` | (sin bloqueo: `UNIQUE` y actualizaciones condicionadas) | 0023 |

### Orden de bloqueo propuesto (`LOCK_ORDER`)

```text
CLINICA → PROPIETARIO → MASCOTA → CITA → REGISTRO_CLINICO → TURNO_CAJA → VENTA → PRODUCTO → ENTRADA_INVENTARIO → RESOLUCION_FACTURACION → PERFIL → USUARIO → ESPECIE → RAZA → VACUNA → SERVICIO → MUNICIPIO
```

Del contenedor a lo contenido ([ADR-0004](../adr/0004-integridad-transaccional.md), decisión 3); los catálogos al final ([DEC-019](DEC-019-catalogos-orden-bloqueo.md)). Atender una cita bloquea `MASCOTA` y `CITA` y luego crea el registro; cerrar una consulta con próximo control bloquea `REGISTRO_CLINICO` y después el `USUARIO` veterinario. *2026-12-23 (ADR-0016):* cerrar una vacunación con lote del inventario bloquea `REGISTRO_CLINICO` y después el `PRODUCTO`; anular una entrada bloquea los `PRODUCTO` de sus líneas y después la `ENTRADA_INVENTARIO`. *2026-12-23 (ADR-0017):* cobrar bloquea `TURNO_CAJA` → `VENTA` → los `PRODUCTO` de sus líneas → `RESOLUCION_FACTURACION`; una nota crédito, `TURNO_CAJA` (si devuelve en efectivo) → `VENTA` → `RESOLUCION_FACTURACION`; enviar o reenviar un documento electrónico, la `VENTA`. *2026-12-25 (ADR-0021):* cerrar, corregir o anular una desparasitación con lote del inventario sigue el mismo orden que la vacuna: `REGISTRO_CLINICO` y después el `PRODUCTO` del lote (anular solo suma y no bloquea el producto); sin raíz nueva en `LOCK_ORDER`.

### Rangos de `per_id` y `pag_id`

Los módulos del dominio empiezan en 100 (`0002_seed_pages_permissions.sql`).

| Rango | Módulo |
| --- | --- |
| 100–109 | `admin/clinicSettings` |
| 110–119 | `admin/species` |
| 120–129 | `admin/breeds` |
| 130–139 | `admin/vaccines` |
| 200–209 | `clinical/owners` |
| 210–219 | `clinical/pets` |
| 220–229 | `clinical/clinicalRecords` |
| 230–239 | `clinical/consultations` |
| 240–249 | `clinical/vaccinations` |
| 250–259 | `clinical/prescriptions` |
| 260–269 | `clinical/dewormings` (en la página Mascotas, 210; ADR-0021) |
| 270–279 | `clinical/attachments` (en la página Mascotas, 210; ADR-0020) |
| 300–309 | `clinical/appointments` (307: agendar fuera de horario, ADR-0019; 308: registrar llegadas a la sala de espera y página 309 "Sala de espera", visible con el 300, ADR-0022) |
| 310–319 | `clinical/reminders` (página 310) |
| 320–329 | `clinical/schedules` (página 320) |
| 330–339 | `clinical/conversations` (página 330 "WhatsApp" en el grupo Pacientes; 330 ver, 331 contestar, 332 gestionar, 333 conectar el número; ADR-0023) |
| 400–409 | `inventory/products` (grupo de menú 400) |
| 410–419 | `inventory/stockMovements` (415: carga desde Excel, fase 11) |
| 500–504 | `admin/services` (página 502; grupo de menú Caja 500) |
| 505–509 | `admin/municipalities` (página 506; los cambios, solo la plataforma) |
| 510–514 | `billing/sales` y `billing/creditNotes` (página 510) |
| 520–529 | `billing/cashSessions` (página 501) |
| 530–539 | `billing/electronicDocuments` |
| 540–549 | `billing/billingSettings` (página 540) |

Los `per_id` exactos y sus `per_key` los fija la ficha de semilla de cada módulo en su desglose.

## Descartado

- **Ids enteros en el dominio:** era la primera propuesta, para seguir a la plantilla; Juan pidió UUID ([ADR-0014](../adr/0014-domainIds.md)).
- **Nombres en español** (`Mascota`, `RegistroClinico`): DEC-017 los fija en inglés; las pantallas siguen en español.

## Qué implica

- Antes de crear una tabla de esta lista, verificar de nuevo que el prefijo siga libre.
- Toda raíz se agrega a `LOCKABLE` (con `idType: "uuid"`) y a `LOCK_ORDER` en `transaction.service.js`, y se actualiza ADR-0004.

## Dónde

`database/migrations/`, `server/src/common/services/transaction.service.js`, `server/src/common/constants/permissions.constants.js`, `server/prisma/seed.js`.
