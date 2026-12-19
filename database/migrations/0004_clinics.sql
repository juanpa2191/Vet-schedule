-- 0004_clinics.sql
-- Qué hace:   crea tbl_clinics (ADR-0005) y siembra la clínica única de la v1 con id fijo
--             00000000-0000-7000-8000-0000000000c1 (ADR-0014). Sin endpoint de creación en la v1, así que
--             no lleva columnas de idempotencia (DATABASE_STANDARD, regla 6).
-- Depende de: bdtemplate.sql (tbl_users, tbl_status), 0001_seed_status.sql.
-- Asume:      tabla nueva. Los datos sembrados son de ejemplo: el administrador los cambia en
--             Administración > Datos de la clínica.

CREATE TABLE `tbl_clinics` (
  `cli_id` char(36) NOT NULL,
  `cli_name` varchar(150) NOT NULL,
  `cli_tax_id` varchar(20) NOT NULL,
  `cli_address` varchar(200) NOT NULL,
  `cli_city` varchar(100) NOT NULL,
  `cli_phone` varchar(30) NOT NULL,
  `cli_email` varchar(150) DEFAULT NULL,
  `cli_timezone` varchar(64) NOT NULL DEFAULT 'America/Bogota',
  `sta_id` int NOT NULL DEFAULT 1,
  `cli_create_by` char(36) DEFAULT NULL,
  `cli_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `cli_update_by` char(36) DEFAULT NULL,
  `cli_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `cli_delete_by` char(36) DEFAULT NULL,
  `cli_delete_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`cli_id`),
  CONSTRAINT `tbl_clinics_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_clinics_create_by` FOREIGN KEY (`cli_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinics_update_by` FOREIGN KEY (`cli_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinics_delete_by` FOREIGN KEY (`cli_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

INSERT INTO `tbl_clinics` (`cli_id`, `cli_name`, `cli_tax_id`, `cli_address`, `cli_city`, `cli_phone`, `cli_timezone`, `sta_id`) VALUES
  ('00000000-0000-7000-8000-0000000000c1', 'Mi clínica veterinaria', '900000000-0', 'Dirección por definir', 'Medellín', '+57 0000000', 'America/Bogota', 1);
