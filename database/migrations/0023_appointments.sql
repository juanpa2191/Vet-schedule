-- 0023_appointments.sql
-- Qué hace:   crea la agenda (ADR-0013): tbl_appointments (cita de una mascota con un veterinario, inicio
--             y fin en UTC, tipo, estado SCHEDULED / CONFIRMED / ATTENDED / NO_SHOW / CANCELLED, la
--             consulta que la generó y el registro que resultó al atenderla) y tbl_appointment_history
--             (cada acción con estados, motivo y el id de operación de la bitácora). Las citas no se
--             borran: las terminales quedan como evidencia (sta_id siempre 1). El cruce de horarios de un
--             veterinario (DOM-06) no cabe en un CHECK: lo garantiza el service bajo el bloqueo del
--             veterinario.
-- Depende de: 0016_clinical_records.sql.
-- Asume:      tablas nuevas.

CREATE TABLE `tbl_appointments` (
  `apt_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `pet_id` char(36) NOT NULL,
  `use_id_vet` char(36) NOT NULL,
  `apt_type` varchar(15) NOT NULL DEFAULT 'CONSULTATION',
  `apt_state` varchar(10) NOT NULL DEFAULT 'SCHEDULED',
  `apt_start` timestamp NOT NULL,
  `apt_end` timestamp NOT NULL,
  `apt_reason` varchar(300) DEFAULT NULL,
  `apt_comments` varchar(1000) DEFAULT NULL,
  `apt_cancel_reason` varchar(300) DEFAULT NULL,
  `clr_id_origin` char(36) DEFAULT NULL,
  `clr_id_attention` char(36) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `apt_create_by` char(36) DEFAULT NULL,
  `apt_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `apt_update_by` char(36) DEFAULT NULL,
  `apt_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `apt_delete_by` char(36) DEFAULT NULL,
  `apt_delete_at` timestamp NULL DEFAULT NULL,
  `apt_idempotency_key` char(36) DEFAULT NULL,
  `apt_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`apt_id`),
  UNIQUE INDEX `uq_appointments_idempotency_key` (`apt_idempotency_key`),
  UNIQUE INDEX `uq_appointments_attention` (`clr_id_attention`),
  INDEX `idx_appointments_vet_start` (`cli_id`, `use_id_vet`, `apt_start`),
  INDEX `idx_appointments_pet_start` (`cli_id`, `pet_id`, `apt_start`),
  INDEX `idx_appointments_clinic_start` (`cli_id`, `apt_start`),
  CONSTRAINT `ck_appointments_type` CHECK (`apt_type` IN ('CONSULTATION', 'CONTROL', 'VACCINATION')),
  CONSTRAINT `ck_appointments_state` CHECK (`apt_state` IN ('SCHEDULED', 'CONFIRMED', 'ATTENDED', 'NO_SHOW', 'CANCELLED')),
  CONSTRAINT `ck_appointments_range` CHECK (`apt_start` < `apt_end`),
  CONSTRAINT `ck_appointments_never_deleted` CHECK (`sta_id` = 1 AND `apt_delete_at` IS NULL AND `apt_delete_by` IS NULL),
  -- Cancelada ⇔ motivo de cancelación; atendida ⇔ registro que resultó.
  CONSTRAINT `ck_appointments_cancelled` CHECK ((`apt_state` = 'CANCELLED') = (`apt_cancel_reason` IS NOT NULL)),
  CONSTRAINT `ck_appointments_attended` CHECK ((`apt_state` = 'ATTENDED') = (`clr_id_attention` IS NOT NULL)),
  CONSTRAINT `tbl_appointments_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_appointments_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_appointments_vet` FOREIGN KEY (`use_id_vet`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_appointments_origin` FOREIGN KEY (`clr_id_origin`) REFERENCES `tbl_clinical_records` (`clr_id`),
  CONSTRAINT `tbl_appointments_attention` FOREIGN KEY (`clr_id_attention`) REFERENCES `tbl_clinical_records` (`clr_id`),
  CONSTRAINT `tbl_appointments_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_appointments_create_by` FOREIGN KEY (`apt_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_appointments_update_by` FOREIGN KEY (`apt_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_appointments_delete_by` FOREIGN KEY (`apt_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_appointment_history` (
  `aph_id` char(36) NOT NULL,
  `apt_id` char(36) NOT NULL,
  `aph_action` varchar(12) NOT NULL,
  `aph_state_from` varchar(10) DEFAULT NULL,
  `aph_state_to` varchar(10) NOT NULL,
  `aph_reason` varchar(300) DEFAULT NULL,
  `aph_operation_id` char(36) NOT NULL,
  `aph_create_by` char(36) DEFAULT NULL,
  `aph_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `aph_idempotency_key` char(36) DEFAULT NULL,
  `aph_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`aph_id`),
  UNIQUE INDEX `uq_appointment_history_idempotency_key` (`aph_idempotency_key`),
  INDEX `idx_appointment_history_appointment` (`apt_id`, `aph_create_at`),
  CONSTRAINT `ck_appointment_history_action` CHECK (`aph_action` IN ('CREATE', 'EDIT', 'RESCHEDULE', 'CONFIRM', 'ATTEND', 'NO_SHOW', 'CANCEL')),
  CONSTRAINT `ck_appointment_history_reason` CHECK (`aph_action` <> 'CANCEL' OR `aph_reason` IS NOT NULL),
  CONSTRAINT `tbl_appointment_history_apt_id` FOREIGN KEY (`apt_id`) REFERENCES `tbl_appointments` (`apt_id`),
  CONSTRAINT `tbl_appointment_history_create_by` FOREIGN KEY (`aph_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
