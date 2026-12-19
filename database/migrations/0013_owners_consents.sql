-- 0013_owners_consents.sql
-- Qué hace:   crea tbl_owners (propietarios de la clínica, ADR-0007) y tbl_data_consents (autorización
--             de datos de la Ley 1581, solo de inserción salvo la revocación). Documento único por
--             clínica entre no eliminados; UNIQUE (cli_id, own_id) sostiene la FK compuesta de la
--             mascota (DOM-01).
-- Depende de: 0004_clinics.sql.
-- Asume:      tablas nuevas.

CREATE TABLE `tbl_owners` (
  `own_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `own_document_type` varchar(5) NOT NULL,
  `own_document_number` varchar(20) NOT NULL,
  `own_name` varchar(150) NOT NULL,
  `own_mobile` varchar(16) NOT NULL,
  `own_email` varchar(150) DEFAULT NULL,
  `own_phone` varchar(30) DEFAULT NULL,
  `own_address` varchar(200) DEFAULT NULL,
  `own_city` varchar(100) DEFAULT NULL,
  `own_contact_name` varchar(150) DEFAULT NULL,
  `own_contact_phone` varchar(30) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `own_document_number_active` varchar(20) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `own_document_number`, NULL)) VIRTUAL,
  `own_create_by` char(36) DEFAULT NULL,
  `own_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `own_update_by` char(36) DEFAULT NULL,
  `own_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `own_delete_by` char(36) DEFAULT NULL,
  `own_delete_at` timestamp NULL DEFAULT NULL,
  `own_idempotency_key` char(36) DEFAULT NULL,
  `own_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`own_id`),
  UNIQUE INDEX `uq_owners_clinic_document_active` (`cli_id`, `own_document_type`, `own_document_number_active`),
  UNIQUE INDEX `uq_owners_clinic_owner` (`cli_id`, `own_id`),
  UNIQUE INDEX `uq_owners_idempotency_key` (`own_idempotency_key`),
  INDEX `idx_owners_clinic_status_name` (`cli_id`, `sta_id`, `own_name`),
  INDEX `idx_owners_clinic_mobile` (`cli_id`, `own_mobile`),
  CONSTRAINT `ck_owners_document_type` CHECK (`own_document_type` IN ('CC', 'NIT', 'CE', 'PAS', 'TI', 'OTHER')),
  CONSTRAINT `tbl_owners_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_owners_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_owners_create_by` FOREIGN KEY (`own_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_owners_update_by` FOREIGN KEY (`own_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_owners_delete_by` FOREIGN KEY (`own_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Cada consentimiento es una fila nueva; vale el más reciente sin revocar. Solo la revocación cambia
-- una fila existente (fecha, motivo y quién), y no se deshace.
CREATE TABLE `tbl_data_consents` (
  `dco_id` char(36) NOT NULL,
  `own_id` char(36) NOT NULL,
  `dco_policy_version` varchar(20) NOT NULL,
  `dco_accepted_at` date NOT NULL,
  `dco_method` varchar(20) NOT NULL,
  `dco_channel_email` tinyint(1) NOT NULL DEFAULT 0,
  `dco_channel_sms` tinyint(1) NOT NULL DEFAULT 0,
  `dco_channel_whatsapp` tinyint(1) NOT NULL DEFAULT 0,
  `dco_revoked_at` timestamp NULL DEFAULT NULL,
  `dco_revoked_reason` varchar(255) DEFAULT NULL,
  `dco_revoked_by` char(36) DEFAULT NULL,
  `dco_create_by` char(36) DEFAULT NULL,
  `dco_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`dco_id`),
  INDEX `idx_data_consents_owner_created` (`own_id`, `dco_create_at`),
  CONSTRAINT `ck_data_consents_method` CHECK (`dco_method` IN ('PAPER_SIGNED', 'DIGITAL_FORM', 'VERBAL_RECORDED')),
  CONSTRAINT `ck_data_consents_revoked` CHECK ((`dco_revoked_at` IS NULL) = (`dco_revoked_reason` IS NULL) AND (`dco_revoked_at` IS NULL) = (`dco_revoked_by` IS NULL)),
  CONSTRAINT `tbl_data_consents_own_id` FOREIGN KEY (`own_id`) REFERENCES `tbl_owners` (`own_id`),
  CONSTRAINT `tbl_data_consents_revoked_by` FOREIGN KEY (`dco_revoked_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_data_consents_create_by` FOREIGN KEY (`dco_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
