-- 0018_consultations.sql
-- Qué hace:   crea el subtipo consulta (ADR-0010): tbl_consultations con la misma clave que la base y
--             FK compuesta (clr_id, clr_type) para que solo cuelgue de un registro CONSULTATION (DOM-08),
--             signos vitales en DECIMAL con rangos físicamente posibles, diagnósticos y planes; y
--             tbl_consultation_exams, una fila por sistema evaluado.
-- Depende de: 0016_clinical_records.sql.
-- Asume:      tablas nuevas.

CREATE TABLE `tbl_consultations` (
  `clr_id` char(36) NOT NULL,
  `clr_type` varchar(20) NOT NULL DEFAULT 'CONSULTATION',
  `con_reason` varchar(500) DEFAULT NULL,
  `con_anamnesis` text DEFAULT NULL,
  `con_weight_kg` decimal(7,3) DEFAULT NULL,
  `con_temperature_c` decimal(4,1) DEFAULT NULL,
  `con_heart_rate` smallint DEFAULT NULL,
  `con_respiratory_rate` smallint DEFAULT NULL,
  `con_crt_seconds` decimal(3,1) DEFAULT NULL,
  `con_mucous_membranes` varchar(100) DEFAULT NULL,
  `con_body_condition` tinyint DEFAULT NULL,
  `con_dehydration_pct` tinyint DEFAULT NULL,
  `con_presumptive_diagnosis` text DEFAULT NULL,
  `con_final_diagnosis` text DEFAULT NULL,
  `con_diagnostic_plan` text DEFAULT NULL,
  `con_therapeutic_plan` text DEFAULT NULL,
  `con_next_control_date` date DEFAULT NULL,
  PRIMARY KEY (`clr_id`),
  -- Prisma pide un UNIQUE con las columnas de la FK compuesta para la relación uno a uno.
  UNIQUE INDEX `uq_consultations_record` (`clr_id`, `clr_type`),
  CONSTRAINT `ck_consultations_type` CHECK (`clr_type` = 'CONSULTATION'),
  CONSTRAINT `ck_consultations_weight` CHECK (`con_weight_kg` IS NULL OR (`con_weight_kg` > 0 AND `con_weight_kg` < 2000)),
  CONSTRAINT `ck_consultations_temperature` CHECK (`con_temperature_c` IS NULL OR `con_temperature_c` BETWEEN 25 AND 45),
  CONSTRAINT `ck_consultations_heart_rate` CHECK (`con_heart_rate` IS NULL OR `con_heart_rate` BETWEEN 10 AND 400),
  CONSTRAINT `ck_consultations_respiratory_rate` CHECK (`con_respiratory_rate` IS NULL OR `con_respiratory_rate` BETWEEN 2 AND 200),
  CONSTRAINT `ck_consultations_crt` CHECK (`con_crt_seconds` IS NULL OR `con_crt_seconds` BETWEEN 0 AND 10),
  CONSTRAINT `ck_consultations_body_condition` CHECK (`con_body_condition` IS NULL OR `con_body_condition` BETWEEN 1 AND 9),
  CONSTRAINT `ck_consultations_dehydration` CHECK (`con_dehydration_pct` IS NULL OR `con_dehydration_pct` BETWEEN 0 AND 15),
  CONSTRAINT `tbl_consultations_record` FOREIGN KEY (`clr_id`, `clr_type`) REFERENCES `tbl_clinical_records` (`clr_id`, `clr_type`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_consultation_exams` (
  `cex_id` char(36) NOT NULL,
  `clr_id` char(36) NOT NULL,
  `cex_system` varchar(20) NOT NULL,
  `cex_status` varchar(15) NOT NULL DEFAULT 'NOT_EVALUATED',
  `cex_notes` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`cex_id`),
  UNIQUE INDEX `uq_consultation_exams_system` (`clr_id`, `cex_system`),
  CONSTRAINT `ck_consultation_exams_system` CHECK (`cex_system` IN ('ATTITUDE', 'LYMPH_NODES', 'CARDIOVASCULAR', 'RESPIRATORY', 'DIGESTIVE', 'URINARY', 'REPRODUCTIVE', 'MUSCULOSKELETAL', 'NERVOUS', 'SKIN', 'EYES', 'EARS')),
  CONSTRAINT `ck_consultation_exams_status` CHECK (`cex_status` IN ('NORMAL', 'ABNORMAL', 'NOT_EVALUATED')),
  CONSTRAINT `tbl_consultation_exams_clr_id` FOREIGN KEY (`clr_id`) REFERENCES `tbl_consultations` (`clr_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
