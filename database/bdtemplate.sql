-- =====================================================================
-- bdtemplate.sql — Schema base CONGELADO de la plantilla.
--
-- Solo estructura (CREATE / ALTER), sin datos. Los catálogos de semilla
-- (estados, páginas, permisos, perfil administrador) van en
-- database/migrations/ y en server/prisma/seed.js.
--
-- Todo cambio posterior va en una migración nueva NNNN_descripcion.sql
-- (engineering/standards/DATABASE_STANDARD.md, regla 1). Este archivo no
-- se edita después de la primera instalación de un proyecto.
--
-- Ids (ADR-0014, DEC-044): toda tabla de datos tiene clave char(36) con un
-- UUID versión 7 que genera el servidor (newId()); las columnas que apuntan
-- a ella también son char(36). Los catálogos versionados con el código
-- (estados, páginas, permisos) conservan ids enteros fijos.
--
-- Convenciones: DEC-006 (autoría), DEC-009 (UTC), DEC-010 (prefijos),
-- DEC-016 (idempotencia), DEC-025 (estados), DEC-026 (excepciones de
-- permisos), ADR-0001 (sesiones), ADR-0002 (bitácora).
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- Estados de visibilidad (DEC-025). Catálogo versionado con el código:
-- sin columnas de autoría.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_status` (
  `sta_id` int NOT NULL,
  `sta_key` varchar(20) NOT NULL,
  `sta_name` varchar(50) NOT NULL,
  PRIMARY KEY (`sta_id`),
  UNIQUE INDEX `uq_status_key` (`sta_key`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Perfiles (ADR-0003). Nombre único entre no eliminados.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_profiles` (
  `pro_id` char(36) NOT NULL,
  `pro_name` varchar(100) NOT NULL,
  `pro_description` varchar(255) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `pro_name_active` varchar(100) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `pro_name`, NULL)) VIRTUAL,
  `pro_create_by` char(36) DEFAULT NULL,
  `pro_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `pro_update_by` char(36) DEFAULT NULL,
  `pro_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `pro_delete_by` char(36) DEFAULT NULL,
  `pro_delete_at` timestamp NULL DEFAULT NULL,
  `pro_idempotency_key` char(36) DEFAULT NULL,
  `pro_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`pro_id`),
  UNIQUE INDEX `uq_profiles_name_active` (`pro_name_active`),
  UNIQUE INDEX `uq_profiles_idempotency_key` (`pro_idempotency_key`),
  INDEX `idx_profiles_status_name` (`sta_id`, `pro_name`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Usuarios. Correo único entre no eliminados; login por correo.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_users` (
  `use_id` char(36) NOT NULL,
  `use_name` varchar(100) NOT NULL,
  `use_lastname` varchar(100) NOT NULL,
  `use_email` varchar(150) NOT NULL,
  `use_password` varchar(100) NOT NULL,
  `pro_id` char(36) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `use_theme_mode` varchar(5) NOT NULL DEFAULT 'light',
  `use_email_active` varchar(150) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `use_email`, NULL)) VIRTUAL,
  `use_create_by` char(36) DEFAULT NULL,
  `use_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `use_update_by` char(36) DEFAULT NULL,
  `use_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `use_delete_by` char(36) DEFAULT NULL,
  `use_delete_at` timestamp NULL DEFAULT NULL,
  `use_idempotency_key` char(36) DEFAULT NULL,
  `use_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`use_id`),
  UNIQUE INDEX `uq_users_email_active` (`use_email_active`),
  UNIQUE INDEX `uq_users_idempotency_key` (`use_idempotency_key`),
  INDEX `idx_users_profile` (`pro_id`, `sta_id`),
  INDEX `idx_users_email` (`use_email`),
  CONSTRAINT `ck_users_theme_mode` CHECK (`use_theme_mode` IN ('light', 'dark'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Páginas del menú (sidebar armado en runtime, GET /app/get_menu).
-- Catálogo versionado con el código.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_pages` (
  `pag_id` int NOT NULL,
  `pag_parent` int DEFAULT NULL,
  `pag_name` varchar(100) NOT NULL,
  `pag_url` varchar(150) DEFAULT NULL,
  `pag_icon` varchar(50) DEFAULT NULL,
  `pag_order` int NOT NULL DEFAULT 0,
  `pag_type` varchar(10) NOT NULL,
  PRIMARY KEY (`pag_id`),
  INDEX `idx_pages_parent_order` (`pag_parent`, `pag_order`),
  CONSTRAINT `ck_pages_type` CHECK (`pag_type` IN ('group', 'item')),
  CONSTRAINT `ck_pages_item_url` CHECK (`pag_type` <> 'item' OR `pag_url` IS NOT NULL)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Permisos (ADR-0003). per_key = ruta en PERMISSIONS (permissions.constants.js).
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_permissions` (
  `per_id` int NOT NULL,
  `pag_id` int DEFAULT NULL,
  `per_key` varchar(100) NOT NULL,
  `per_name` varchar(100) NOT NULL,
  PRIMARY KEY (`per_id`),
  UNIQUE INDEX `uq_permissions_key` (`per_key`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Permisos del perfil: tabla de unión que expresa una decisión; se audita
-- en la bitácora (ASIGNAR / REVOCAR), sin columnas de autoría.
CREATE TABLE `tbl_profile_permissions` (
  `pro_id` char(36) NOT NULL,
  `per_id` int NOT NULL,
  PRIMARY KEY (`pro_id`, `per_id`),
  INDEX `idx_profile_permissions_permission` (`per_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Qué permiso hace visible cada página del menú.
CREATE TABLE `tbl_page_permissions` (
  `pag_id` int NOT NULL,
  `per_id` int NOT NULL,
  PRIMARY KEY (`pag_id`, `per_id`),
  INDEX `idx_page_permissions_permission` (`per_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Excepciones por usuario: 1 concede, 0 niega (DEC-026).
CREATE TABLE `tbl_user_permissions` (
  `use_id` char(36) NOT NULL,
  `per_id` int NOT NULL,
  `usp_granted` tinyint NOT NULL,
  PRIMARY KEY (`use_id`, `per_id`),
  INDEX `idx_user_permissions_permission` (`per_id`),
  CONSTRAINT `ck_user_permissions_granted` CHECK (`usp_granted` IN (0, 1))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Sesiones (ADR-0001, DEC-002). Registro transitorio: se borra físicamente.
-- Solo el SHA-256 del refresh token.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_sessions` (
  `ses_id` char(36) NOT NULL,
  `ses_key` char(36) NOT NULL,
  `use_id` char(36) NOT NULL,
  `ses_refresh_hash` char(64) NOT NULL,
  `ses_previous_hash` char(64) DEFAULT NULL,
  `ses_rotated_at` datetime(3) DEFAULT NULL,
  `ses_expires_at` datetime NOT NULL,
  `ses_ip` varchar(45) DEFAULT NULL,
  `ses_user_agent` varchar(255) DEFAULT NULL,
  `ses_create_by` char(36) DEFAULT NULL,
  `ses_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `ses_update_by` char(36) DEFAULT NULL,
  `ses_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`ses_id`),
  UNIQUE INDEX `uq_sessions_key` (`ses_key`),
  UNIQUE INDEX `uq_sessions_refresh_hash` (`ses_refresh_hash`),
  INDEX `idx_sessions_previous_hash` (`ses_previous_hash`),
  INDEX `idx_sessions_user_expires` (`use_id`, `ses_expires_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Intentos de login por cuenta (DEC-003). Registro transitorio.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_login_attempts` (
  `lat_id` char(36) NOT NULL,
  `use_id` char(36) NOT NULL,
  `lat_failed_count` int NOT NULL DEFAULT 0,
  `lat_lock_count` int NOT NULL DEFAULT 0,
  `lat_locked_until` datetime DEFAULT NULL,
  `lat_create_by` char(36) DEFAULT NULL,
  `lat_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `lat_update_by` char(36) DEFAULT NULL,
  `lat_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`lat_id`),
  UNIQUE INDEX `uq_login_attempts_user` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Bitácora funcional (ADR-0002, DEC-007). Solo INSERT / SELECT.
-- ---------------------------------------------------------------------
CREATE TABLE `tbl_audit_log` (
  `aud_id` char(36) NOT NULL,
  `aud_operation_id` char(36) NOT NULL,
  `aud_entity` varchar(50) NOT NULL,
  `aud_record_id` varchar(50) DEFAULT NULL,
  `aud_field` varchar(100) DEFAULT NULL,
  `aud_old_value` text DEFAULT NULL,
  `aud_new_value` text DEFAULT NULL,
  `aud_operation` varchar(40) NOT NULL,
  `use_id` char(36) DEFAULT NULL,
  `aud_ip` varchar(45) DEFAULT NULL,
  `aud_create_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`aud_id`),
  INDEX `idx_audit_log_entity_record` (`aud_entity`, `aud_record_id`, `aud_create_at`),
  INDEX `idx_audit_log_operation` (`aud_operation_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Llaves foráneas (al final por la referencia circular usuarios ↔ perfiles).
-- ---------------------------------------------------------------------
ALTER TABLE `tbl_profiles`
  ADD CONSTRAINT `tbl_profiles_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  ADD CONSTRAINT `tbl_profiles_create_by` FOREIGN KEY (`pro_create_by`) REFERENCES `tbl_users` (`use_id`),
  ADD CONSTRAINT `tbl_profiles_update_by` FOREIGN KEY (`pro_update_by`) REFERENCES `tbl_users` (`use_id`),
  ADD CONSTRAINT `tbl_profiles_delete_by` FOREIGN KEY (`pro_delete_by`) REFERENCES `tbl_users` (`use_id`);

ALTER TABLE `tbl_users`
  ADD CONSTRAINT `tbl_users_pro_id` FOREIGN KEY (`pro_id`) REFERENCES `tbl_profiles` (`pro_id`),
  ADD CONSTRAINT `tbl_users_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  ADD CONSTRAINT `tbl_users_create_by` FOREIGN KEY (`use_create_by`) REFERENCES `tbl_users` (`use_id`),
  ADD CONSTRAINT `tbl_users_update_by` FOREIGN KEY (`use_update_by`) REFERENCES `tbl_users` (`use_id`),
  ADD CONSTRAINT `tbl_users_delete_by` FOREIGN KEY (`use_delete_by`) REFERENCES `tbl_users` (`use_id`);

ALTER TABLE `tbl_pages`
  ADD CONSTRAINT `tbl_pages_parent` FOREIGN KEY (`pag_parent`) REFERENCES `tbl_pages` (`pag_id`);

ALTER TABLE `tbl_permissions`
  ADD CONSTRAINT `tbl_permissions_pag_id` FOREIGN KEY (`pag_id`) REFERENCES `tbl_pages` (`pag_id`);

ALTER TABLE `tbl_profile_permissions`
  ADD CONSTRAINT `tbl_profile_permissions_pro_id` FOREIGN KEY (`pro_id`) REFERENCES `tbl_profiles` (`pro_id`),
  ADD CONSTRAINT `tbl_profile_permissions_per_id` FOREIGN KEY (`per_id`) REFERENCES `tbl_permissions` (`per_id`);

ALTER TABLE `tbl_page_permissions`
  ADD CONSTRAINT `tbl_page_permissions_pag_id` FOREIGN KEY (`pag_id`) REFERENCES `tbl_pages` (`pag_id`),
  ADD CONSTRAINT `tbl_page_permissions_per_id` FOREIGN KEY (`per_id`) REFERENCES `tbl_permissions` (`per_id`);

ALTER TABLE `tbl_user_permissions`
  ADD CONSTRAINT `tbl_user_permissions_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`),
  ADD CONSTRAINT `tbl_user_permissions_per_id` FOREIGN KEY (`per_id`) REFERENCES `tbl_permissions` (`per_id`);

ALTER TABLE `tbl_sessions`
  ADD CONSTRAINT `tbl_sessions_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`);

ALTER TABLE `tbl_login_attempts`
  ADD CONSTRAINT `tbl_login_attempts_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`);

ALTER TABLE `tbl_audit_log`
  ADD CONSTRAINT `tbl_audit_log_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`);
