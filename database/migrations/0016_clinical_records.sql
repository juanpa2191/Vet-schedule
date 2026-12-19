-- 0016_clinical_records.sql
-- Qué hace:   crea la base de la historia clínica (ADR-0009): tbl_clinical_records (un registro por
--             atención, con tipo, estado OPEN / CLOSED / VOIDED, veterinario responsable, cierre y
--             anulación) y tbl_clinical_record_history (cada acción con estados, motivo y el id de
--             operación de la bitácora). Nada se borra: sta_id queda siempre en 1 (DOM-03).
--             UNIQUE (clr_id, clr_type) sostiene la FK compuesta de cada subtipo (DOM-08).
-- Depende de: 0014_pets.sql.
-- Asume:      tablas nuevas; tbl_pets sin UNIQUE (cli_id, pet_id).

ALTER TABLE `tbl_pets` ADD UNIQUE INDEX `uq_pets_clinic_pet` (`cli_id`, `pet_id`);

CREATE TABLE `tbl_clinical_records` (
  `clr_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `pet_id` char(36) NOT NULL,
  `clr_type` varchar(20) NOT NULL,
  `clr_state` varchar(10) NOT NULL DEFAULT 'OPEN',
  `clr_attended_at` timestamp NOT NULL,
  `use_id_vet` char(36) NOT NULL,
  `clr_closed_at` timestamp NULL DEFAULT NULL,
  `clr_closed_by` char(36) DEFAULT NULL,
  `clr_voided_at` timestamp NULL DEFAULT NULL,
  `clr_voided_by` char(36) DEFAULT NULL,
  `clr_void_reason` varchar(500) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `clr_create_by` char(36) DEFAULT NULL,
  `clr_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `clr_update_by` char(36) DEFAULT NULL,
  `clr_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `clr_delete_by` char(36) DEFAULT NULL,
  `clr_delete_at` timestamp NULL DEFAULT NULL,
  `clr_idempotency_key` char(36) DEFAULT NULL,
  `clr_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`clr_id`),
  UNIQUE INDEX `uq_clinical_records_id_type` (`clr_id`, `clr_type`),
  UNIQUE INDEX `uq_clinical_records_idempotency_key` (`clr_idempotency_key`),
  INDEX `idx_clinical_records_pet_attended` (`cli_id`, `pet_id`, `clr_attended_at`),
  INDEX `idx_clinical_records_vet_state` (`cli_id`, `use_id_vet`, `clr_state`),
  CONSTRAINT `ck_clinical_records_type` CHECK (`clr_type` IN ('CONSULTATION', 'VACCINATION', 'PRESCRIPTION')),
  CONSTRAINT `ck_clinical_records_state` CHECK (`clr_state` IN ('OPEN', 'CLOSED', 'VOIDED')),
  CONSTRAINT `ck_clinical_records_never_deleted` CHECK (`sta_id` = 1 AND `clr_delete_at` IS NULL AND `clr_delete_by` IS NULL),
  -- DOM-05: cerrado ⇔ fecha y autor de cierre (un anulado puede haber estado cerrado antes).
  CONSTRAINT `ck_clinical_records_closed` CHECK (
    (`clr_closed_at` IS NULL) = (`clr_closed_by` IS NULL)
    AND (`clr_state` <> 'CLOSED' OR `clr_closed_at` IS NOT NULL)
    AND (`clr_state` <> 'OPEN' OR `clr_closed_at` IS NULL)
  ),
  -- DOM-05: anulado ⇔ fecha, autor y motivo de anulación.
  CONSTRAINT `ck_clinical_records_voided` CHECK (
    (`clr_state` = 'VOIDED') = (`clr_voided_at` IS NOT NULL)
    AND (`clr_voided_at` IS NULL) = (`clr_voided_by` IS NULL)
    AND (`clr_voided_at` IS NULL) = (`clr_void_reason` IS NULL)
  ),
  CONSTRAINT `tbl_clinical_records_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_clinical_records_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_clinical_records_vet` FOREIGN KEY (`use_id_vet`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinical_records_closed_by` FOREIGN KEY (`clr_closed_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinical_records_voided_by` FOREIGN KEY (`clr_voided_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinical_records_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_clinical_records_create_by` FOREIGN KEY (`clr_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinical_records_update_by` FOREIGN KEY (`clr_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinical_records_delete_by` FOREIGN KEY (`clr_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Historial obligatorio (WORKFLOW_STANDARD, regla 4): una fila por acción, en la misma transacción.
-- crh_operation_id es el aud_operation_id de la bitácora: une el porqué (aquí) con el qué cambió (allá).
CREATE TABLE `tbl_clinical_record_history` (
  `crh_id` char(36) NOT NULL,
  `clr_id` char(36) NOT NULL,
  `crh_action` varchar(10) NOT NULL,
  `crh_state_from` varchar(10) DEFAULT NULL,
  `crh_state_to` varchar(10) NOT NULL,
  `crh_reason` varchar(500) DEFAULT NULL,
  `crh_operation_id` char(36) NOT NULL,
  `crh_create_by` char(36) DEFAULT NULL,
  `crh_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `crh_idempotency_key` char(36) DEFAULT NULL,
  `crh_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`crh_id`),
  UNIQUE INDEX `uq_clinical_record_history_idempotency_key` (`crh_idempotency_key`),
  INDEX `idx_clinical_record_history_record` (`clr_id`, `crh_create_at`),
  CONSTRAINT `ck_clinical_record_history_action` CHECK (`crh_action` IN ('CREATE', 'CLOSE', 'CORRECT', 'VOID')),
  CONSTRAINT `ck_clinical_record_history_states` CHECK (
    `crh_state_to` IN ('OPEN', 'CLOSED', 'VOIDED') AND (`crh_state_from` IS NULL OR `crh_state_from` IN ('OPEN', 'CLOSED', 'VOIDED'))
  ),
  CONSTRAINT `ck_clinical_record_history_reason` CHECK (`crh_action` NOT IN ('CORRECT', 'VOID') OR `crh_reason` IS NOT NULL),
  CONSTRAINT `tbl_clinical_record_history_clr_id` FOREIGN KEY (`clr_id`) REFERENCES `tbl_clinical_records` (`clr_id`),
  CONSTRAINT `tbl_clinical_record_history_create_by` FOREIGN KEY (`crh_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
