-- 0034_reminders.sql
-- Qué hace:   recordatorios al propietario (ADR-0018): configuración por clínica (tbl_reminder_settings,
--             apagada por defecto) y un registro por aviso (tbl_reminders) de cita o de próxima dosis de
--             vacuna, con el canal, el destino, el texto enviado, el estado y los intentos. El UNIQUE de
--             tipo, origen, fecha objetivo y número de reenvío hace que un mismo aviso se cree una sola
--             vez aunque dos corridas se crucen (DOM-28). Las FK a la cita, el registro de la vacunación,
--             el propietario y la mascota son compuestas con cli_id (ADR-0015, decisión 8).
-- Depende de: 0013_owners_consents.sql, 0016_clinical_records.sql, 0023_appointments.sql, 0025_multi_clinic.sql,
--             0027_inventory.sql (uq_clinical_records_clinic_record).
-- Asume:      prefijos rst y rem libres (DEC-043).

ALTER TABLE `tbl_appointments` ADD UNIQUE INDEX `uq_appointments_clinic_appointment` (`cli_id`, `apt_id`);

CREATE TABLE `tbl_reminder_settings` (
  `rst_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `rst_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `rst_email_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `rst_whatsapp_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `rst_preferred_channel` varchar(10) DEFAULT NULL,
  `rst_appointment_hours` smallint NOT NULL DEFAULT 24,
  `rst_vaccine_days` smallint NOT NULL DEFAULT 7,
  `rst_window_start` time NOT NULL DEFAULT '08:00:00',
  `rst_window_end` time NOT NULL DEFAULT '20:00:00',
  `rst_provider` varchar(20) NOT NULL DEFAULT 'SIMULATED',
  `rst_credentials_enc` varchar(4000) DEFAULT NULL,
  `rst_credentials_at` timestamp NULL DEFAULT NULL,
  `rst_tested_at` timestamp NULL DEFAULT NULL,
  `rst_create_by` char(36) DEFAULT NULL,
  `rst_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `rst_update_by` char(36) DEFAULT NULL,
  `rst_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`rst_id`),
  UNIQUE INDEX `uq_reminder_settings_clinic` (`cli_id`),
  CONSTRAINT `ck_reminder_settings_flags` CHECK (`rst_enabled` IN (0, 1) AND `rst_email_enabled` IN (0, 1) AND `rst_whatsapp_enabled` IN (0, 1)),
  CONSTRAINT `ck_reminder_settings_preferred` CHECK (
    `rst_preferred_channel` IS NULL
    OR (`rst_preferred_channel` = 'EMAIL' AND `rst_email_enabled` = 1)
    OR (`rst_preferred_channel` = 'WHATSAPP' AND `rst_whatsapp_enabled` = 1)
  ),
  CONSTRAINT `ck_reminder_settings_times` CHECK (`rst_appointment_hours` BETWEEN 2 AND 72 AND `rst_vaccine_days` BETWEEN 1 AND 30),
  CONSTRAINT `ck_reminder_settings_window` CHECK (`rst_window_start` >= '06:00:00' AND `rst_window_end` <= '22:00:00' AND `rst_window_start` < `rst_window_end`),
  CONSTRAINT `ck_reminder_settings_enabled` CHECK (`rst_enabled` = 0 OR (`rst_preferred_channel` IS NOT NULL AND `rst_tested_at` IS NOT NULL)),
  CONSTRAINT `ck_reminder_settings_provider` CHECK (`rst_provider` IN ('SIMULATED')),
  CONSTRAINT `tbl_reminder_settings_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_reminder_settings_create_by` FOREIGN KEY (`rst_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_reminder_settings_update_by` FOREIGN KEY (`rst_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_reminders` (
  `rem_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `rem_type` varchar(20) NOT NULL,
  `apt_id` char(36) DEFAULT NULL,
  `clr_id` char(36) DEFAULT NULL,
  `rem_source_id` char(36) NOT NULL,
  `rem_target_at` timestamp NOT NULL,
  `rem_resend_seq` tinyint NOT NULL DEFAULT 0,
  `rem_resent_from` char(36) DEFAULT NULL,
  `own_id` char(36) NOT NULL,
  `pet_id` char(36) NOT NULL,
  `rem_scheduled_at` timestamp NOT NULL,
  `rem_state` varchar(10) NOT NULL DEFAULT 'PENDING',
  `rem_channel` varchar(10) DEFAULT NULL,
  `rem_destination` varchar(160) DEFAULT NULL,
  `rem_message` varchar(2000) DEFAULT NULL,
  `rem_attempts` tinyint NOT NULL DEFAULT 0,
  `rem_last_error` varchar(300) DEFAULT NULL,
  `rem_reason` varchar(300) DEFAULT NULL,
  `rem_provider_ref` varchar(120) DEFAULT NULL,
  `rem_sent_at` timestamp NULL DEFAULT NULL,
  `rem_create_by` char(36) DEFAULT NULL,
  `rem_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `rem_update_by` char(36) DEFAULT NULL,
  `rem_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`rem_id`),
  UNIQUE INDEX `uq_reminders_source` (`cli_id`, `rem_type`, `rem_source_id`, `rem_target_at`, `rem_resend_seq`),
  UNIQUE INDEX `uq_reminders_resent_from` (`rem_resent_from`),
  INDEX `idx_reminders_clinic_state_scheduled` (`cli_id`, `rem_state`, `rem_scheduled_at`),
  INDEX `idx_reminders_clinic_created` (`cli_id`, `rem_create_at`),
  INDEX `idx_reminders_clinic_pet` (`cli_id`, `pet_id`, `rem_create_at`),
  INDEX `idx_reminders_clinic_appointment` (`cli_id`, `apt_id`),
  CONSTRAINT `ck_reminders_type` CHECK (`rem_type` IN ('APPOINTMENT', 'VACCINE_DUE')),
  CONSTRAINT `ck_reminders_source` CHECK (
    (`rem_type` = 'APPOINTMENT' AND `apt_id` IS NOT NULL AND `clr_id` IS NULL AND `rem_source_id` = `apt_id`)
    OR (`rem_type` = 'VACCINE_DUE' AND `clr_id` IS NOT NULL AND `apt_id` IS NULL AND `rem_source_id` = `clr_id`)
  ),
  CONSTRAINT `ck_reminders_state` CHECK (`rem_state` IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED')),
  CONSTRAINT `ck_reminders_channel` CHECK (`rem_channel` IS NULL OR `rem_channel` IN ('EMAIL', 'WHATSAPP')),
  CONSTRAINT `ck_reminders_sent` CHECK (`rem_state` <> 'SENT' OR (`rem_channel` IS NOT NULL AND `rem_destination` IS NOT NULL AND `rem_message` IS NOT NULL AND `rem_sent_at` IS NOT NULL)),
  CONSTRAINT `ck_reminders_resend` CHECK ((`rem_resend_seq` = 0) = (`rem_resent_from` IS NULL)),
  CONSTRAINT `ck_reminders_attempts` CHECK (`rem_attempts` BETWEEN 0 AND 3),
  CONSTRAINT `tbl_reminders_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_reminders_appointment` FOREIGN KEY (`cli_id`, `apt_id`) REFERENCES `tbl_appointments` (`cli_id`, `apt_id`),
  CONSTRAINT `tbl_reminders_record` FOREIGN KEY (`cli_id`, `clr_id`) REFERENCES `tbl_clinical_records` (`cli_id`, `clr_id`),
  CONSTRAINT `tbl_reminders_owner` FOREIGN KEY (`cli_id`, `own_id`) REFERENCES `tbl_owners` (`cli_id`, `own_id`),
  CONSTRAINT `tbl_reminders_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_reminders_resent_from` FOREIGN KEY (`rem_resent_from`) REFERENCES `tbl_reminders` (`rem_id`),
  CONSTRAINT `tbl_reminders_create_by` FOREIGN KEY (`rem_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_reminders_update_by` FOREIGN KEY (`rem_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
