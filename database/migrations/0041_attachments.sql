-- 0041_attachments.sql
-- Qué hace:   adjuntos de la historia clínica y foto de la mascota (ADR-0020):
--             1. tbl_attachments: archivo de una mascota y, si lo nombra, de un registro clínico de esa
--                mascota (DOM-30), con categoría, título, fecha del examen, nombre original (solo para
--                mostrar), tipo reconocido por el contenido, tamaño (1 byte a 10 MB), huella SHA-256 y
--                ruta interna generada por el servidor (única). No se edita ni se borra: se anula con
--                motivo (anulado ⇔ motivo, fecha y autor). FK compuestas con cli_id a la mascota y al
--                registro (ADR-0015, decisión 8). UNIQUE (cli_id, att_id) sostiene la FK desde tbl_pets.
--             2. tbl_pets.att_id_photo: la foto vigente, FK (cli_id, att_id_photo) al adjunto.
--             3. Acciones ATTACH y DETACH en ck_clinical_record_history_action; DETACH lleva motivo
--                (ck_clinical_record_history_reason). Caben en crh_action varchar(10).
-- Depende de: 0014_pets.sql, 0016_clinical_records.sql (uq_pets_clinic_pet), 0027_inventory.sql
--             (uq_clinical_records_clinic_record).
-- Asume:      prefijo att libre (DEC-043); los CHECK del historial existen con los valores de 0016.

CREATE TABLE `tbl_attachments` (
  `att_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `pet_id` char(36) NOT NULL,
  `clr_id` char(36) DEFAULT NULL,
  `att_category` varchar(12) NOT NULL,
  `att_title` varchar(120) DEFAULT NULL,
  `att_taken_on` date DEFAULT NULL,
  `att_original_name` varchar(255) NOT NULL,
  `att_mime` varchar(40) NOT NULL,
  `att_size` int NOT NULL,
  `att_sha256` char(64) NOT NULL,
  `att_storage_key` varchar(200) NOT NULL,
  `att_state` varchar(8) NOT NULL DEFAULT 'ACTIVE',
  `att_void_reason` varchar(300) DEFAULT NULL,
  `att_voided_by` char(36) DEFAULT NULL,
  `att_voided_at` timestamp NULL DEFAULT NULL,
  `att_create_by` char(36) DEFAULT NULL,
  `att_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `att_update_by` char(36) DEFAULT NULL,
  `att_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `att_idempotency_key` char(36) DEFAULT NULL,
  `att_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`att_id`),
  UNIQUE INDEX `uq_attachments_clinic_attachment` (`cli_id`, `att_id`),
  UNIQUE INDEX `uq_attachments_storage_key` (`att_storage_key`),
  UNIQUE INDEX `uq_attachments_idempotency_key` (`att_idempotency_key`),
  INDEX `idx_attachments_clinic_pet_created` (`cli_id`, `pet_id`, `att_create_at`),
  INDEX `idx_attachments_clinic_record` (`cli_id`, `clr_id`),
  CONSTRAINT `ck_attachments_category` CHECK (`att_category` IN ('PHOTO', 'LAB', 'IMAGING', 'DOCUMENT', 'OTHER', 'PET_PHOTO')),
  CONSTRAINT `ck_attachments_mime` CHECK (`att_mime` IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  CONSTRAINT `ck_attachments_size` CHECK (`att_size` > 0 AND `att_size` <= 10485760),
  CONSTRAINT `ck_attachments_state` CHECK (`att_state` IN ('ACTIVE', 'VOIDED')),
  CONSTRAINT `ck_attachments_voided` CHECK (
    (`att_state` = 'VOIDED') = (`att_void_reason` IS NOT NULL AND `att_voided_at` IS NOT NULL AND `att_voided_by` IS NOT NULL)
  ),
  CONSTRAINT `ck_attachments_pet_photo` CHECK (`att_category` <> 'PET_PHOTO' OR (`clr_id` IS NULL AND `att_mime` <> 'application/pdf')),
  CONSTRAINT `tbl_attachments_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_attachments_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_attachments_record` FOREIGN KEY (`cli_id`, `clr_id`) REFERENCES `tbl_clinical_records` (`cli_id`, `clr_id`),
  CONSTRAINT `tbl_attachments_voided_by` FOREIGN KEY (`att_voided_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_attachments_create_by` FOREIGN KEY (`att_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_attachments_update_by` FOREIGN KEY (`att_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

ALTER TABLE `tbl_pets`
  ADD COLUMN `att_id_photo` char(36) DEFAULT NULL AFTER `pet_diet`,
  ADD CONSTRAINT `tbl_pets_photo` FOREIGN KEY (`cli_id`, `att_id_photo`) REFERENCES `tbl_attachments` (`cli_id`, `att_id`);

ALTER TABLE `tbl_clinical_record_history`
  DROP CHECK `ck_clinical_record_history_action`,
  DROP CHECK `ck_clinical_record_history_reason`;

ALTER TABLE `tbl_clinical_record_history`
  ADD CONSTRAINT `ck_clinical_record_history_action` CHECK (`crh_action` IN ('CREATE', 'CLOSE', 'CORRECT', 'VOID', 'ATTACH', 'DETACH')),
  ADD CONSTRAINT `ck_clinical_record_history_reason` CHECK (`crh_action` NOT IN ('CORRECT', 'VOID', 'DETACH') OR `crh_reason` IS NOT NULL);
