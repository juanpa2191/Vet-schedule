-- 0009_veterinary_catalogs.sql
-- Qué hace:   crea los catálogos veterinarios (ADR-0006): tbl_species y tbl_breeds (globales) y
--             tbl_vaccines (de la clínica, cli_id). Nombre único entre no eliminados (columna generada
--             *_name_active) e índice (estado, nombre) para el selector (DEC-023).
-- Depende de: 0004_clinics.sql.
-- Asume:      tablas nuevas.

CREATE TABLE `tbl_species` (
  `spe_id` char(36) NOT NULL,
  `spe_name` varchar(80) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `spe_name_active` varchar(80) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `spe_name`, NULL)) VIRTUAL,
  `spe_create_by` char(36) DEFAULT NULL,
  `spe_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `spe_update_by` char(36) DEFAULT NULL,
  `spe_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `spe_delete_by` char(36) DEFAULT NULL,
  `spe_delete_at` timestamp NULL DEFAULT NULL,
  `spe_idempotency_key` char(36) DEFAULT NULL,
  `spe_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`spe_id`),
  UNIQUE INDEX `uq_species_name_active` (`spe_name_active`),
  UNIQUE INDEX `uq_species_idempotency_key` (`spe_idempotency_key`),
  INDEX `idx_species_status_name` (`sta_id`, `spe_name`),
  CONSTRAINT `tbl_species_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_species_create_by` FOREIGN KEY (`spe_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_species_update_by` FOREIGN KEY (`spe_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_species_delete_by` FOREIGN KEY (`spe_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- La raza pertenece a una especie. UNIQUE (spe_id, bre_id) sostiene la FK compuesta de la mascota
-- (DOM-07: la raza es de la especie elegida, ADR-0008).
CREATE TABLE `tbl_breeds` (
  `bre_id` char(36) NOT NULL,
  `spe_id` char(36) NOT NULL,
  `bre_name` varchar(80) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `bre_name_active` varchar(80) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `bre_name`, NULL)) VIRTUAL,
  `bre_create_by` char(36) DEFAULT NULL,
  `bre_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `bre_update_by` char(36) DEFAULT NULL,
  `bre_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `bre_delete_by` char(36) DEFAULT NULL,
  `bre_delete_at` timestamp NULL DEFAULT NULL,
  `bre_idempotency_key` char(36) DEFAULT NULL,
  `bre_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`bre_id`),
  UNIQUE INDEX `uq_breeds_species_name_active` (`spe_id`, `bre_name_active`),
  UNIQUE INDEX `uq_breeds_species_breed` (`spe_id`, `bre_id`),
  UNIQUE INDEX `uq_breeds_idempotency_key` (`bre_idempotency_key`),
  INDEX `idx_breeds_status_name` (`sta_id`, `bre_name`),
  INDEX `idx_breeds_species_status_name` (`spe_id`, `sta_id`, `bre_name`),
  CONSTRAINT `tbl_breeds_spe_id` FOREIGN KEY (`spe_id`) REFERENCES `tbl_species` (`spe_id`),
  CONSTRAINT `tbl_breeds_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_breeds_create_by` FOREIGN KEY (`bre_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_breeds_update_by` FOREIGN KEY (`bre_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_breeds_delete_by` FOREIGN KEY (`bre_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Vacunas de la clínica. spe_id NULL = sirve para cualquier especie; vcn_booster_days NULL = sin
-- refuerzo sugerido. El índice (cli_id, sta_id, vcn_name) es el (estado, nombre) de DEC-023 dentro del
-- alcance de la clínica, y sostiene la FK de cli_id.
CREATE TABLE `tbl_vaccines` (
  `vcn_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `vcn_name` varchar(80) NOT NULL,
  `spe_id` char(36) DEFAULT NULL,
  `vcn_booster_days` smallint DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `vcn_name_active` varchar(80) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `vcn_name`, NULL)) VIRTUAL,
  `vcn_create_by` char(36) DEFAULT NULL,
  `vcn_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `vcn_update_by` char(36) DEFAULT NULL,
  `vcn_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `vcn_delete_by` char(36) DEFAULT NULL,
  `vcn_delete_at` timestamp NULL DEFAULT NULL,
  `vcn_idempotency_key` char(36) DEFAULT NULL,
  `vcn_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`vcn_id`),
  UNIQUE INDEX `uq_vaccines_clinic_name_active` (`cli_id`, `vcn_name_active`),
  UNIQUE INDEX `uq_vaccines_idempotency_key` (`vcn_idempotency_key`),
  INDEX `idx_vaccines_clinic_status_name` (`cli_id`, `sta_id`, `vcn_name`),
  CONSTRAINT `ck_vaccines_booster_days` CHECK (`vcn_booster_days` IS NULL OR `vcn_booster_days` BETWEEN 1 AND 1095),
  CONSTRAINT `tbl_vaccines_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_vaccines_spe_id` FOREIGN KEY (`spe_id`) REFERENCES `tbl_species` (`spe_id`),
  CONSTRAINT `tbl_vaccines_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_vaccines_create_by` FOREIGN KEY (`vcn_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vaccines_update_by` FOREIGN KEY (`vcn_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vaccines_delete_by` FOREIGN KEY (`vcn_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
