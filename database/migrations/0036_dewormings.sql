-- 0036_dewormings.sql
-- Qué hace:   crea el subtipo desparasitación (ADR-0021): tbl_dewormings con la misma clave que la base y
--             FK compuesta (clr_id, clr_type) a un registro DEWORMING (DOM-08); tipo (interna, externa o
--             las dos); producto del inventario (lote y cantidad usada, con 2 decimales) o escrito, uno de
--             los dos (DOM-32); dosis, vía, peso, próxima fecha y observaciones. Amplía los CHECK de tipo
--             de registro, de servicio cobrable, de cita, de movimiento del inventario (DEWORMING resta y
--             DEWORMING_VOID suma, los dos con su registro de origen; la devolución con motivo) y de
--             recordatorio (DEWORMING_DUE con el registro de la desparasitación). Agrega a tbl_clinics los
--             días que suma la próxima fecha sugerida: 90 la interna y 30 la externa, de 7 a 365.
-- Depende de: 0016_clinical_records.sql, 0023_appointments.sql, 0027_inventory.sql, 0029_billing.sql,
--             0034_reminders.sql.
-- Asume:      tabla nueva; prefijo dwm libre (DEC-043); los CHECK existen con los valores de 0016, 0023,
--             0029 y 0034.

CREATE TABLE `tbl_dewormings` (
  `clr_id` char(36) NOT NULL,
  `clr_type` varchar(20) NOT NULL DEFAULT 'DEWORMING',
  `dwm_type` varchar(10) NOT NULL,
  `plt_id` char(36) DEFAULT NULL,
  `dwm_quantity` decimal(12,2) DEFAULT NULL,
  `dwm_product_other` varchar(150) DEFAULT NULL,
  `dwm_dose` varchar(120) DEFAULT NULL,
  `dwm_route` varchar(12) DEFAULT NULL,
  `dwm_weight_kg` decimal(7,3) DEFAULT NULL,
  `dwm_next_date` date DEFAULT NULL,
  `dwm_observations` varchar(1000) DEFAULT NULL,
  PRIMARY KEY (`clr_id`),
  UNIQUE INDEX `uq_dewormings_record` (`clr_id`, `clr_type`),
  INDEX `idx_dewormings_next_date` (`dwm_next_date`),
  CONSTRAINT `ck_dewormings_record_type` CHECK (`clr_type` = 'DEWORMING'),
  CONSTRAINT `ck_dewormings_type` CHECK (`dwm_type` IN ('INTERNAL', 'EXTERNAL', 'BOTH')),
  CONSTRAINT `ck_dewormings_route` CHECK (`dwm_route` IS NULL OR `dwm_route` IN ('ORAL', 'TOPICAL', 'INJECTABLE', 'OTHER')),
  CONSTRAINT `ck_dewormings_product_one` CHECK (
    (`plt_id` IS NOT NULL AND `dwm_quantity` > 0 AND `dwm_product_other` IS NULL)
    OR (`plt_id` IS NULL AND `dwm_quantity` IS NULL AND `dwm_product_other` IS NOT NULL)
  ),
  CONSTRAINT `ck_dewormings_weight` CHECK (`dwm_weight_kg` IS NULL OR (`dwm_weight_kg` > 0 AND `dwm_weight_kg` <= 150)),
  CONSTRAINT `tbl_dewormings_record` FOREIGN KEY (`clr_id`, `clr_type`) REFERENCES `tbl_clinical_records` (`clr_id`, `clr_type`),
  CONSTRAINT `tbl_dewormings_plt_id` FOREIGN KEY (`plt_id`) REFERENCES `tbl_product_lots` (`plt_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

ALTER TABLE `tbl_clinical_records`
  DROP CHECK `ck_clinical_records_type`,
  ADD CONSTRAINT `ck_clinical_records_type` CHECK (`clr_type` IN ('CONSULTATION', 'VACCINATION', 'PRESCRIPTION', 'DEWORMING'));

ALTER TABLE `tbl_services`
  DROP CHECK `ck_services_attention`,
  ADD CONSTRAINT `ck_services_attention` CHECK (`svc_attention` IS NULL OR `svc_attention` IN ('CONSULTATION', 'VACCINATION', 'DEWORMING'));

ALTER TABLE `tbl_appointments`
  DROP CHECK `ck_appointments_type`,
  ADD CONSTRAINT `ck_appointments_type` CHECK (`apt_type` IN ('CONSULTATION', 'CONTROL', 'VACCINATION', 'DEWORMING'));

ALTER TABLE `tbl_stock_movements`
  DROP CHECK `ck_stock_movements_type`,
  DROP CHECK `ck_stock_movements_sign`,
  DROP CHECK `ck_stock_movements_record`,
  DROP CHECK `ck_stock_movements_reason`;

ALTER TABLE `tbl_stock_movements`
  ADD CONSTRAINT `ck_stock_movements_type` CHECK (`smv_type` IN (
    'ENTRY', 'ENTRY_VOID', 'VACCINATION', 'VACCINATION_VOID', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_IN', 'ADJUST_OUT', 'WRITE_OFF',
    'SALE', 'SALE_RETURN', 'DEWORMING', 'DEWORMING_VOID'
  )),
  ADD CONSTRAINT `ck_stock_movements_sign` CHECK (
    (`smv_type` IN ('ENTRY', 'VACCINATION_VOID', 'ADJUST_IN', 'SALE_RETURN', 'DEWORMING_VOID') AND `smv_quantity` > 0)
    OR (`smv_type` IN ('ENTRY_VOID', 'VACCINATION', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_OUT', 'WRITE_OFF', 'SALE', 'DEWORMING') AND `smv_quantity` < 0)
  ),
  ADD CONSTRAINT `ck_stock_movements_record` CHECK (
    (`smv_type` IN ('VACCINATION', 'VACCINATION_VOID', 'DEWORMING', 'DEWORMING_VOID') AND `clr_id` IS NOT NULL)
    OR `smv_type` = 'PATIENT_USE'
    OR (`smv_type` NOT IN ('VACCINATION', 'VACCINATION_VOID', 'DEWORMING', 'DEWORMING_VOID', 'PATIENT_USE') AND `clr_id` IS NULL)
  ),
  ADD CONSTRAINT `ck_stock_movements_reason` CHECK (
    `smv_type` NOT IN ('ADJUST_IN', 'ADJUST_OUT', 'WRITE_OFF', 'ENTRY_VOID', 'VACCINATION_VOID', 'DEWORMING_VOID') OR `smv_reason` IS NOT NULL
  );

ALTER TABLE `tbl_reminders`
  DROP CHECK `ck_reminders_type`,
  DROP CHECK `ck_reminders_source`;

ALTER TABLE `tbl_reminders`
  ADD CONSTRAINT `ck_reminders_type` CHECK (`rem_type` IN ('APPOINTMENT', 'VACCINE_DUE', 'DEWORMING_DUE')),
  ADD CONSTRAINT `ck_reminders_source` CHECK (
    (`rem_type` = 'APPOINTMENT' AND `apt_id` IS NOT NULL AND `clr_id` IS NULL AND `rem_source_id` = `apt_id`)
    OR (`rem_type` IN ('VACCINE_DUE', 'DEWORMING_DUE') AND `clr_id` IS NOT NULL AND `apt_id` IS NULL AND `rem_source_id` = `clr_id`)
  );

ALTER TABLE `tbl_clinics`
  ADD COLUMN `cli_deworm_internal_days` smallint NOT NULL DEFAULT 90 AFTER `cli_inventory_expiry_days`,
  ADD COLUMN `cli_deworm_external_days` smallint NOT NULL DEFAULT 30 AFTER `cli_deworm_internal_days`,
  ADD CONSTRAINT `ck_clinics_deworm_days` CHECK (`cli_deworm_internal_days` BETWEEN 7 AND 365 AND `cli_deworm_external_days` BETWEEN 7 AND 365);
