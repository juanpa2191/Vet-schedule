-- 0020_vaccinations.sql
-- Qué hace:   crea el subtipo vacunación (ADR-0011): tbl_vaccinations con la misma clave que la base y
--             FK compuesta (clr_id, clr_type) a un registro VACCINATION (DOM-08); vacuna del catálogo
--             de la clínica o escrita, una de las dos; lote, laboratorio, vencimiento del lote y la
--             fecha de próxima dosis que decide el veterinario.
-- Depende de: 0016_clinical_records.sql, 0009_veterinary_catalogs.sql.
-- Asume:      tabla nueva.

CREATE TABLE `tbl_vaccinations` (
  `clr_id` char(36) NOT NULL,
  `clr_type` varchar(20) NOT NULL DEFAULT 'VACCINATION',
  `vcn_id` char(36) DEFAULT NULL,
  `vac_vaccine_other` varchar(80) DEFAULT NULL,
  `vac_laboratory` varchar(80) DEFAULT NULL,
  `vac_lot` varchar(40) DEFAULT NULL,
  `vac_lot_expiry` date DEFAULT NULL,
  `vac_next_dose_date` date DEFAULT NULL,
  `vac_notes` varchar(1000) DEFAULT NULL,
  PRIMARY KEY (`clr_id`),
  UNIQUE INDEX `uq_vaccinations_record` (`clr_id`, `clr_type`),
  INDEX `idx_vaccinations_next_dose` (`vac_next_dose_date`),
  CONSTRAINT `ck_vaccinations_type` CHECK (`clr_type` = 'VACCINATION'),
  CONSTRAINT `ck_vaccinations_vaccine_one` CHECK ((`vcn_id` IS NULL) <> (`vac_vaccine_other` IS NULL)),
  CONSTRAINT `tbl_vaccinations_record` FOREIGN KEY (`clr_id`, `clr_type`) REFERENCES `tbl_clinical_records` (`clr_id`, `clr_type`),
  CONSTRAINT `tbl_vaccinations_vcn_id` FOREIGN KEY (`vcn_id`) REFERENCES `tbl_vaccines` (`vcn_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
