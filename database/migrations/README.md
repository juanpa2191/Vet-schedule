# Migraciones

Estándar completo: [`engineering/standards/DATABASE_STANDARD.md`](../../engineering/standards/DATABASE_STANDARD.md).

- Provisionar desde cero: `../bdtemplate.sql` y después todas las migraciones en orden numérico.
- En desarrollo lo hace solo el servidor al arrancar (`DB_AUTO_SETUP=true`, [DEC-037](../../engineering/decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)), o a mano con `npm run db:setup` en `server/`. Lo aplicado queda en `tbl_schema_migrations` con su huella SHA-256: una migración aplicada que cambia de contenido detiene el arranque.
- Nombre: `NNNN_descripcion_corta.sql`, número siguiente al más alto. Un archivo = un cambio lógico. Encabezado obligatorio (qué hace, de qué depende, qué asume).
- Una migración aplicada no se edita: se corrige con otra.
- Después de aplicar una migración que cambia estructura: `npx prisma db pull` y `npx prisma generate` en `server/`, y renombrar las relaciones de autoría.

## Invariantes declaradas en el esquema

| ID | Restricción | Migración |
| --- | --- | --- |
| INV-D01 | ~~`uq_profiles_name_active`: nombre de perfil único entre no eliminados~~ Reemplazada por INV-D25 (único por clínica) | `bdtemplate.sql` |
| INV-D02 | `uq_users_email_active`: correo de usuario único entre no eliminados | `bdtemplate.sql` |
| INV-D03 | `ck_user_permissions_granted`: una excepción concede (1) o niega (0) | `bdtemplate.sql` |
| INV-D04 | `ck_users_theme_mode`: tema `light` o `dark` | `bdtemplate.sql` |
| INV-D05 | `ck_pages_item_url`: una página de tipo `item` tiene URL | `bdtemplate.sql` |
| INV-D06 | `tbl_users_cli_id` (`cli_id NOT NULL`): todo usuario pertenece a una clínica (ADR-0005) | `0005_users_clinic_professional.sql` |
| INV-D07 | `uq_user_signatures_user`: una firma por usuario | `0006_user_signatures.sql` |
| INV-D08 | `ck_user_signatures_mime` y `ck_user_signatures_size`: firma PNG o JPEG de 1 byte a 200 KB | `0006_user_signatures.sql` |
| INV-D09 | `uq_species_name_active`: nombre de especie único entre no eliminadas (ADR-0006) | `0009_veterinary_catalogs.sql` |
| INV-D10 | `uq_breeds_species_name_active`: nombre de raza único dentro de su especie entre no eliminadas | `0009_veterinary_catalogs.sql` |
| INV-D11 | `uq_vaccines_clinic_name_active`: nombre de vacuna único en la clínica entre no eliminadas; `ck_vaccines_booster_days`: refuerzo vacío o de 1 a 1095 días | `0009_veterinary_catalogs.sql` |
| INV-D12 | `uq_owners_clinic_document_active`: documento de propietario único por clínica entre no eliminados (ADR-0007); `ck_owners_document_type` | `0013_owners_consents.sql` |
| INV-D13 | `ck_data_consents_method` y `ck_data_consents_revoked`: método conocido; revocado ⇔ fecha, motivo y autor | `0013_owners_consents.sql` |
| INV-D14 | `tbl_pets_owner` (FK `(cli_id, own_id)`): mascota y propietario de la misma clínica (DOM-01); `uq_pets_clinic_record_number` (DOM-11) | `0014_pets.sql` |
| INV-D15 | `ck_pets_species_one`, `ck_pets_breed_at_most_one`, `ck_pets_breed_needs_species` y FK `(spe_id, bre_id)`: especie del catálogo o escrita, raza de esa especie (DOM-07) | `0014_pets.sql` |
| INV-D16 | `ck_pets_microchip` (15 dígitos), `uq_pets_clinic_microchip_active`, `ck_pets_deceased_after_birth`, `ck_pets_estimated_needs_date` | `0014_pets.sql` |
| INV-D17 | `ck_clinical_records_never_deleted` (DOM-03), `ck_clinical_records_closed` y `ck_clinical_records_voided` (DOM-05), `ck_clinical_records_type` y `_state` | `0016_clinical_records.sql` |
| INV-D18 | `tbl_clinical_records_pet` (FK `(cli_id, pet_id)`) y `uq_clinical_records_id_type` para la FK de cada subtipo (DOM-08); `ck_clinical_record_history_reason`: corregir y anular llevan motivo | `0016_clinical_records.sql` |
| INV-D19 | `tbl_consultations_record` (FK `(clr_id, clr_type)`) y `ck_consultations_type`: la consulta solo cuelga de un registro CONSULTATION (DOM-08); `ck_consultations_*`: signos vitales en rangos posibles | `0018_consultations.sql` |
| INV-D20 | `uq_consultation_exams_system`, `ck_consultation_exams_system` y `_status`: un sistema por consulta, con valores conocidos | `0018_consultations.sql` |
| INV-D21 | `tbl_vaccinations_record` (FK `(clr_id, clr_type)`) y `ck_vaccinations_type` (DOM-08); `ck_vaccinations_vaccine_one`: vacuna del catálogo o escrita, una de las dos (ADR-0011) | `0020_vaccinations.sql` |
| INV-D22 | `tbl_prescriptions_record` y `ck_prescriptions_type` (DOM-08); `uq_prescriptions_clinic_number`: número de fórmula único por clínica; `uq_prescription_items_order` y `ck_prescription_items_quantity` (ADR-0012) | `0021_prescriptions.sql` |
| INV-D23 | `ck_appointments_type`, `_state`, `_range` (inicio < fin), `_never_deleted`, `_cancelled` (cancelada ⇔ motivo) y `_attended` (atendida ⇔ registro); FK `(cli_id, pet_id)` a la mascota; `uq_appointments_attention`: un registro atiende una sola cita (ADR-0013). El cruce de horarios (DOM-06) no cabe en un `CHECK`: lo garantiza el bloqueo del veterinario | `0023_appointments.sql` |
| INV-D24 | `ck_appointment_history_action` y `ck_appointment_history_reason`: cancelar lleva motivo | `0023_appointments.sql` |
| INV-D25 | `tbl_profiles_cli_id` (`cli_id NOT NULL`), `uq_profiles_clinic_name_active` (nombre único por clínica, reemplaza a INV-D01), `uq_profiles_clinic_base_key` y `ck_profiles_base_key`: un perfil base de cada tipo por clínica; `tbl_users_profile` (FK `(cli_id, pro_id)`): usuario y perfil de la misma clínica (ADR-0015) | `0025_multi_clinic.sql` |
| INV-D26 | `ck_products_type`, `_unit`, `_tracks_lots`, `_min_stock`, `_sale_price`, `_never_deleted` (DOM-18) y `_vaccine_type` (solo una vacuna se liga al catálogo); `tbl_products_vaccine` (FK `(cli_id, vcn_id)`): la vacuna ligada es de la misma clínica | `0027_inventory.sql` |
| INV-D27 | `ck_product_lots_shape`: un lote por defecto no tiene número ni vencimiento, uno real tiene los dos; un solo lote por defecto por producto; `tbl_product_lots_prd_id` | `0027_inventory.sql` |
| INV-D28 | `ck_stock_entries_state` y `ck_stock_entries_voided`: anulada ⇔ fecha, autor y motivo | `0027_inventory.sql` |
| INV-D29 | `ck_stock_movements_type`, `_sign` (signo según el tipo, DOM-16), `_entry` (entrada solo en `ENTRY` y `ENTRY_VOID`), `_record`, `_reason` (ajuste y baja con motivo) y `_unit_cost`; FK `(cli_id, prd_id)`, `(prd_id, plt_id)`, `(cli_id, sen_id)` y `(cli_id, clr_id)` (DOM-17) | `0027_inventory.sql` |
| INV-D30 | `ck_vaccinations_lot_needs_vaccine`: el lote del inventario va con una vacuna del catálogo; `ck_clinics_inventory_expiry_days`: de 1 a 365 días | `0027_inventory.sql` |
| INV-D31 | `ck_sales_paid` y `ck_sales_discarded`: una venta pagada tiene documento, número, totales, turno y quién cobró; una descartada, quién, cuándo y por qué | `0029_billing.sql` |
| INV-D32 | `ck_sale_lines_amounts`: total = base + IVA, importes no negativos; `ck_sale_lines_kind`: servicio o producto; `ck_sale_lines_moves_stock`: solo un producto con lote descuenta | `0029_billing.sql` |
| INV-D33 | `uq_sales_clinic_number`, `uq_credit_notes_clinic_number`: un número por prefijo y clínica; `uq_invoice_resolutions_active`: una resolución activa por tipo | `0029_billing.sql` |
| INV-D34 | `uq_cash_sessions_open_user`: un turno abierto por usuario; `ck_cash_movements_amount`: valor positivo con motivo | `0029_billing.sql` |
| INV-D35 | `uq_sale_lines_charged_attention`: una atención se cobra una vez; `ck_credit_notes_cash`: la devolución en efectivo va con su turno | `0029_billing.sql` |
| INV-D36 | `ck_billing_settings_electronic`: el modo electrónico exige datos fiscales; `ck_stock_movements_sale` y `ck_stock_movements_credit_note`: la venta y la devolución van con su documento | `0029_billing.sql` |
| INV-D37 | `ck_clinic_hours_range`, `ck_vet_hours_range`, `ck_clinic_closures_range` y `ck_vet_absences_range`: un tramo abre antes de cerrar (un cierre sin horas es el día completo); `ck_clinic_hours_weekday`, `ck_vet_hours_weekday`: días 1 a 7 y 8 para festivos | `0031_schedules.sql` |
| INV-D38 | `uq_reminders_source`: un aviso por tipo, origen, fecha objetivo y reenvío; `ck_reminders_source`: el aviso de cita lleva la cita y el de vacuna el registro de la vacunación; `ck_reminders_sent`: un aviso enviado tiene canal, destino, texto y fecha; `ck_reminder_settings_enabled`: activo solo con canal preferido y prueba hecha | `0034_reminders.sql` |
| INV-D39 | `tbl_dewormings_record` (FK `(clr_id, clr_type)`) y `ck_dewormings_record_type` (DOM-08); `ck_dewormings_product_one`: producto del inventario con lote y cantidad, o escrito (DOM-32); `ck_dewormings_type`, `_route` y `_weight`; `ck_clinics_deworm_days` (7 a 365) | `0036_dewormings.sql` |
| INV-D40 | `ck_appointments_state` con `ARRIVED`; `ck_appointments_arrived`: una cita en sala tiene hora de llegada; `ck_appointments_walk_in` y `_urgent` en (0, 1); `ck_appointment_history_action` con `CHECK_IN`, `UNDO_CHECK_IN` y `URGENT` (ADR-0022) | `0039_waiting_room.sql` |
| INV-D41 | `tbl_attachments_pet` y `tbl_attachments_record` (FK `(cli_id, pet_id)` y `(cli_id, clr_id)`, DOM-30); `ck_attachments_category`, `_mime`, `_size` (1 byte a 10 MB), `_state`, `_voided` (anulado ⇔ motivo, fecha y autor) y `_pet_photo` (la foto de perfil es imagen y no va a un registro); `uq_attachments_storage_key`; `tbl_pets_photo` (FK `(cli_id, att_id_photo)`, DOM-33); `ck_clinical_record_history_action` con `ATTACH` y `DETACH`, y `DETACH` con motivo | `0041_attachments.sql` |
| INV-D42 | `uq_whatsapp_accounts_clinic` (un número por clínica) y `uq_whatsapp_accounts_phone_number` (el id del número, único en toda la base); `ck_whatsapp_accounts_provider`, `_state`, `_display_phone` (E.164); `uq_conversations_clinic_contact` (una conversación por clínica y número) y `ck_conversations_contact`, `_state`, `_unread` (≥ 0), `_pet_needs_owner`; FK `(cli_id, own_id)` y `(cli_id, pet_id)`; `uq_conversation_messages_provider_id` (DOM-35), `_idempotency_key` y `_file_key`; `ck_conversation_messages_in` (un recibido no tiene autor del equipo y está `RECEIVED`), `_out` (un saliente nunca está `RECEIVED`), `_from_phone`, `_file`, `_mime`; FK `(cli_id, cnv_id)` y `(cli_id, rem_id)` (`uq_reminders_clinic_reminder`) (ADR-0023) | `0043_whatsapp_conversations.sql` |
