-- 0043_whatsapp_conversations.sql
-- Qué hace:   bandeja de WhatsApp de la clínica (ADR-0023):
--             1. tbl_whatsapp_accounts: el número de WhatsApp de cada clínica (uno por clínica), con el
--                proveedor, el número visible en E.164, el id del número en el proveedor (único en toda
--                la base: el webhook encuentra la clínica por él), las credenciales cifradas con
--                MESSAGING_SECRETS_KEY y el estado (ACTIVE, DISCONNECTED, SUSPENDED).
--             2. tbl_conversations: una conversación por clínica y número de contacto (E.164), ligada
--                opcionalmente a un propietario y a una mascota (FK compuestas con cli_id), con el
--                último mensaje recibido (ventana de 24 horas), el último mensaje, su vista previa y
--                los no leídos. La mascota solo va con propietario.
--             3. tbl_conversation_messages: mensajes recibidos (IN, RECEIVED, sin autor del equipo) y
--                enviados (OUT: PENDING → SENT → DELIVERED → READ | FAILED), con el id de WhatsApp único
--                (DOM-35: un reintento de Meta no duplica), el archivo recibido en FILES_DIR (DEC-049),
--                la clave de idempotencia de la respuesta (DEC-016) y el aviso de origen (rem_id).
--             4. UNIQUE (cli_id, rem_id) en tbl_reminders para la FK compuesta del aviso de origen.
-- Depende de: 0013_owners_consents.sql (uq_owners_clinic_owner), 0016_clinical_records.sql
--             (uq_pets_clinic_pet), 0025_multi_clinic.sql, 0034_reminders.sql.
-- Asume:      prefijos wac, cnv y cms libres (DEC-043).

ALTER TABLE `tbl_reminders` ADD UNIQUE INDEX `uq_reminders_clinic_reminder` (`cli_id`, `rem_id`);

CREATE TABLE `tbl_whatsapp_accounts` (
  `wac_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `wac_provider` varchar(20) NOT NULL DEFAULT 'SIMULATED',
  `wac_display_phone` varchar(16) NOT NULL,
  `wac_phone_number_id` varchar(64) NOT NULL,
  `wac_waba_id` varchar(64) DEFAULT NULL,
  `wac_credentials_enc` varchar(4000) DEFAULT NULL,
  `wac_coexistence` tinyint(1) NOT NULL DEFAULT 0,
  `wac_state` varchar(12) NOT NULL DEFAULT 'ACTIVE',
  `wac_connected_at` timestamp NULL DEFAULT NULL,
  `wac_create_by` char(36) DEFAULT NULL,
  `wac_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `wac_update_by` char(36) DEFAULT NULL,
  `wac_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`wac_id`),
  UNIQUE INDEX `uq_whatsapp_accounts_clinic` (`cli_id`),
  UNIQUE INDEX `uq_whatsapp_accounts_phone_number` (`wac_phone_number_id`),
  CONSTRAINT `ck_whatsapp_accounts_provider` CHECK (`wac_provider` IN ('SIMULATED')),
  CONSTRAINT `ck_whatsapp_accounts_state` CHECK (`wac_state` IN ('ACTIVE', 'DISCONNECTED', 'SUSPENDED')),
  CONSTRAINT `ck_whatsapp_accounts_display_phone` CHECK (REGEXP_LIKE(`wac_display_phone`, '^[+][1-9][0-9]{7,14}$')),
  CONSTRAINT `ck_whatsapp_accounts_coexistence` CHECK (`wac_coexistence` IN (0, 1)),
  CONSTRAINT `tbl_whatsapp_accounts_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_whatsapp_accounts_create_by` FOREIGN KEY (`wac_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_whatsapp_accounts_update_by` FOREIGN KEY (`wac_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_conversations` (
  `cnv_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `cnv_contact` varchar(16) NOT NULL,
  `cnv_contact_name` varchar(150) DEFAULT NULL,
  `own_id` char(36) DEFAULT NULL,
  `pet_id` char(36) DEFAULT NULL,
  `use_id_assigned` char(36) DEFAULT NULL,
  `cnv_state` varchar(6) NOT NULL DEFAULT 'OPEN',
  `cnv_last_inbound_at` timestamp(3) NULL DEFAULT NULL,
  `cnv_last_message_at` timestamp(3) NOT NULL,
  `cnv_last_preview` varchar(200) DEFAULT NULL,
  `cnv_unread` int NOT NULL DEFAULT 0,
  `cnv_create_by` char(36) DEFAULT NULL,
  `cnv_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cnv_update_by` char(36) DEFAULT NULL,
  `cnv_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cnv_id`),
  UNIQUE INDEX `uq_conversations_clinic_contact` (`cli_id`, `cnv_contact`),
  UNIQUE INDEX `uq_conversations_clinic_conversation` (`cli_id`, `cnv_id`),
  INDEX `idx_conversations_clinic_state_last` (`cli_id`, `cnv_state`, `cnv_last_message_at`),
  INDEX `idx_conversations_clinic_owner` (`cli_id`, `own_id`),
  INDEX `idx_conversations_clinic_pet` (`cli_id`, `pet_id`),
  CONSTRAINT `ck_conversations_state` CHECK (`cnv_state` IN ('OPEN', 'CLOSED')),
  CONSTRAINT `ck_conversations_unread` CHECK (`cnv_unread` >= 0),
  CONSTRAINT `ck_conversations_contact` CHECK (REGEXP_LIKE(`cnv_contact`, '^[+][1-9][0-9]{7,14}$')),
  CONSTRAINT `ck_conversations_pet_needs_owner` CHECK (`pet_id` IS NULL OR `own_id` IS NOT NULL),
  CONSTRAINT `tbl_conversations_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_conversations_owner` FOREIGN KEY (`cli_id`, `own_id`) REFERENCES `tbl_owners` (`cli_id`, `own_id`),
  CONSTRAINT `tbl_conversations_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_conversations_assigned` FOREIGN KEY (`use_id_assigned`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_conversations_create_by` FOREIGN KEY (`cnv_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_conversations_update_by` FOREIGN KEY (`cnv_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_conversation_messages` (
  `cms_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `cnv_id` char(36) NOT NULL,
  `cms_direction` varchar(3) NOT NULL,
  `cms_type` varchar(12) NOT NULL,
  `cms_text` text DEFAULT NULL,
  `cms_file_key` varchar(200) DEFAULT NULL,
  `cms_file_mime` varchar(40) DEFAULT NULL,
  `cms_file_name` varchar(255) DEFAULT NULL,
  `cms_file_size` int DEFAULT NULL,
  `cms_provider_id` varchar(128) DEFAULT NULL,
  `cms_state` varchar(10) NOT NULL,
  `cms_error` varchar(300) DEFAULT NULL,
  `use_id_author` char(36) DEFAULT NULL,
  `rem_id` char(36) DEFAULT NULL,
  `cms_idempotency_key` char(36) DEFAULT NULL,
  `cms_idempotency_hash` char(64) DEFAULT NULL,
  `cms_from_phone` tinyint(1) NOT NULL DEFAULT 0,
  `cms_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cms_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cms_update_at` timestamp(3) NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`cms_id`),
  UNIQUE INDEX `uq_conversation_messages_provider_id` (`cms_provider_id`),
  UNIQUE INDEX `uq_conversation_messages_idempotency_key` (`cms_idempotency_key`),
  UNIQUE INDEX `uq_conversation_messages_file_key` (`cms_file_key`),
  INDEX `idx_conversation_messages_clinic_conversation_at` (`cli_id`, `cnv_id`, `cms_at`),
  INDEX `idx_conversation_messages_clinic_reminder` (`cli_id`, `rem_id`),
  CONSTRAINT `ck_conversation_messages_direction` CHECK (`cms_direction` IN ('IN', 'OUT')),
  CONSTRAINT `ck_conversation_messages_type` CHECK (`cms_type` IN ('TEXT', 'IMAGE', 'DOCUMENT', 'AUDIO', 'TEMPLATE', 'UNSUPPORTED')),
  CONSTRAINT `ck_conversation_messages_state` CHECK (`cms_state` IN ('RECEIVED', 'PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED')),
  CONSTRAINT `ck_conversation_messages_in` CHECK (`cms_direction` <> 'IN' OR (`use_id_author` IS NULL AND `cms_state` = 'RECEIVED')),
  CONSTRAINT `ck_conversation_messages_out` CHECK (`cms_direction` <> 'OUT' OR `cms_state` <> 'RECEIVED'),
  CONSTRAINT `ck_conversation_messages_from_phone` CHECK (`cms_from_phone` IN (0, 1) AND (`cms_from_phone` = 0 OR `cms_direction` = 'OUT')),
  CONSTRAINT `ck_conversation_messages_file` CHECK (
    `cms_file_key` IS NULL
    OR (`cms_file_mime` IS NOT NULL AND `cms_file_size` IS NOT NULL AND `cms_file_size` > 0 AND `cms_file_size` <= 16777216)
  ),
  CONSTRAINT `ck_conversation_messages_mime` CHECK (
    `cms_file_mime` IS NULL
    OR `cms_file_mime` IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'audio/ogg', 'audio/mpeg', 'audio/aac', 'audio/mp4')
  ),
  CONSTRAINT `tbl_conversation_messages_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_conversation_messages_conversation` FOREIGN KEY (`cli_id`, `cnv_id`) REFERENCES `tbl_conversations` (`cli_id`, `cnv_id`),
  CONSTRAINT `tbl_conversation_messages_reminder` FOREIGN KEY (`cli_id`, `rem_id`) REFERENCES `tbl_reminders` (`cli_id`, `rem_id`),
  CONSTRAINT `tbl_conversation_messages_author` FOREIGN KEY (`use_id_author`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
