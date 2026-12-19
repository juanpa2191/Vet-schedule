-- 0021_prescriptions.sql
-- Qué hace:   crea el subtipo fórmula médica (ADR-0012): tbl_prescriptions con la misma clave que la
--             base y FK compuesta (clr_id, clr_type) a un registro PRESCRIPTION (DOM-08); número de
--             fórmula consecutivo por clínica (asignado bajo el bloqueo de la clínica); consulta de
--             origen opcional; y tbl_prescription_items, los medicamentos en orden.
-- Depende de: 0018_consultations.sql.
-- Asume:      tablas nuevas.

CREATE TABLE `tbl_prescriptions` (
  `clr_id` char(36) NOT NULL,
  `clr_type` varchar(20) NOT NULL DEFAULT 'PRESCRIPTION',
  `cli_id` char(36) NOT NULL,
  `prs_number` int unsigned NOT NULL,
  `clr_id_consultation` char(36) DEFAULT NULL,
  `prs_diagnosis` varchar(1000) DEFAULT NULL,
  `prs_notes` varchar(2000) DEFAULT NULL,
  PRIMARY KEY (`clr_id`),
  UNIQUE INDEX `uq_prescriptions_record` (`clr_id`, `clr_type`),
  UNIQUE INDEX `uq_prescriptions_clinic_number` (`cli_id`, `prs_number`),
  INDEX `idx_prescriptions_consultation` (`clr_id_consultation`),
  CONSTRAINT `ck_prescriptions_type` CHECK (`clr_type` = 'PRESCRIPTION'),
  CONSTRAINT `tbl_prescriptions_record` FOREIGN KEY (`clr_id`, `clr_type`) REFERENCES `tbl_clinical_records` (`clr_id`, `clr_type`),
  CONSTRAINT `tbl_prescriptions_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_prescriptions_consultation` FOREIGN KEY (`clr_id_consultation`) REFERENCES `tbl_consultations` (`clr_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_prescription_items` (
  `pri_id` char(36) NOT NULL,
  `clr_id` char(36) NOT NULL,
  `pri_order` tinyint unsigned NOT NULL,
  `pri_drug` varchar(150) NOT NULL,
  `pri_presentation` varchar(100) DEFAULT NULL,
  `pri_dose` varchar(100) NOT NULL,
  `pri_route` varchar(50) DEFAULT NULL,
  `pri_frequency` varchar(100) NOT NULL,
  `pri_duration` varchar(100) NOT NULL,
  `pri_quantity` smallint unsigned DEFAULT NULL,
  `pri_instructions` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`pri_id`),
  UNIQUE INDEX `uq_prescription_items_order` (`clr_id`, `pri_order`),
  CONSTRAINT `ck_prescription_items_quantity` CHECK (`pri_quantity` IS NULL OR `pri_quantity` > 0),
  CONSTRAINT `tbl_prescription_items_clr_id` FOREIGN KEY (`clr_id`) REFERENCES `tbl_prescriptions` (`clr_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
