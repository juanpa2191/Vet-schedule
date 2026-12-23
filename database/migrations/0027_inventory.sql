-- 0027_inventory.sql
-- Qué hace:   crea el inventario (ADR-0016):
--             1. tbl_products: productos de cada clínica (cli_id), por tipo y con una unidad; la vacuna del
--                catálogo ligada solo en el tipo vacuna, de la misma clínica (FK (cli_id, vcn_id)).
--             2. tbl_product_lots: lotes del producto con número y vencimiento; un producto sin lotes tiene
--                un único lote interno sin número ni vencimiento (plt_is_default).
--             3. tbl_stock_entries: entradas de compra (documento con proveedor), anulables con motivo.
--             4. tbl_stock_movements: movimientos solo de inserción con la cantidad con signo; el stock es su
--                suma (ADR-0004, decisión 6). FK compuestas para que nunca crucen de clínica.
--             5. plt_id opcional en tbl_vaccinations (lote del inventario) y los días de "por vencer" de la
--                clínica (cli_inventory_expiry_days, 60 por defecto).
-- Depende de: 0004_clinics.sql, 0009_veterinary_catalogs.sql, 0016_clinical_records.sql, 0020_vaccinations.sql.
-- Asume:      tablas nuevas; tbl_vaccines y tbl_clinical_records sin UNIQUE (cli_id, <id>).

ALTER TABLE `tbl_vaccines` ADD UNIQUE INDEX `uq_vaccines_clinic_vaccine` (`cli_id`, `vcn_id`);
ALTER TABLE `tbl_clinical_records` ADD UNIQUE INDEX `uq_clinical_records_clinic_record` (`cli_id`, `clr_id`);

ALTER TABLE `tbl_clinics`
  ADD COLUMN `cli_inventory_expiry_days` smallint NOT NULL DEFAULT 60 AFTER `cli_timezone`,
  ADD CONSTRAINT `ck_clinics_inventory_expiry_days` CHECK (`cli_inventory_expiry_days` BETWEEN 1 AND 365);

CREATE TABLE `tbl_products` (
  `prd_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `prd_name` varchar(120) NOT NULL,
  `prd_type` varchar(20) NOT NULL,
  `prd_unit` varchar(20) NOT NULL,
  `prd_presentation` varchar(80) DEFAULT NULL,
  `prd_brand` varchar(80) DEFAULT NULL,
  `prd_code` varchar(40) DEFAULT NULL,
  `prd_tracks_lots` tinyint(1) NOT NULL DEFAULT 1,
  `prd_min_stock` decimal(12,2) DEFAULT NULL,
  `prd_sale_price` decimal(18,2) DEFAULT NULL,
  `vcn_id` char(36) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `prd_name_key` varchar(202) GENERATED ALWAYS AS (CONCAT(`prd_name`, '|', COALESCE(`prd_presentation`, ''))) VIRTUAL,
  `prd_create_by` char(36) DEFAULT NULL,
  `prd_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `prd_update_by` char(36) DEFAULT NULL,
  `prd_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `prd_delete_by` char(36) DEFAULT NULL,
  `prd_delete_at` timestamp NULL DEFAULT NULL,
  `prd_idempotency_key` char(36) DEFAULT NULL,
  `prd_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`prd_id`),
  UNIQUE INDEX `uq_products_clinic_product` (`cli_id`, `prd_id`),
  UNIQUE INDEX `uq_products_clinic_name` (`cli_id`, `prd_name_key`),
  UNIQUE INDEX `uq_products_clinic_code` (`cli_id`, `prd_code`),
  UNIQUE INDEX `uq_products_idempotency_key` (`prd_idempotency_key`),
  INDEX `idx_products_clinic_status_name` (`cli_id`, `sta_id`, `prd_name`),
  INDEX `idx_products_clinic_type` (`cli_id`, `prd_type`),
  INDEX `idx_products_clinic_vaccine` (`cli_id`, `vcn_id`),
  CONSTRAINT `ck_products_type` CHECK (`prd_type` IN ('MEDICATION', 'VACCINE', 'MEDICAL_SUPPLY', 'RETAIL')),
  CONSTRAINT `ck_products_unit` CHECK (`prd_unit` IN ('UNIT', 'TABLET', 'CAPSULE', 'ML', 'BOTTLE', 'AMPOULE', 'DOSE', 'SACHET', 'BOX', 'G', 'KG')),
  CONSTRAINT `ck_products_tracks_lots` CHECK (`prd_tracks_lots` IN (0, 1)),
  CONSTRAINT `ck_products_min_stock` CHECK (`prd_min_stock` IS NULL OR `prd_min_stock` >= 0),
  CONSTRAINT `ck_products_sale_price` CHECK (`prd_sale_price` IS NULL OR `prd_sale_price` >= 0),
  CONSTRAINT `ck_products_vaccine_type` CHECK (`vcn_id` IS NULL OR `prd_type` = 'VACCINE'),
  CONSTRAINT `ck_products_never_deleted` CHECK (`sta_id` <> 3),
  CONSTRAINT `tbl_products_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_products_vaccine` FOREIGN KEY (`cli_id`, `vcn_id`) REFERENCES `tbl_vaccines` (`cli_id`, `vcn_id`),
  CONSTRAINT `tbl_products_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_products_create_by` FOREIGN KEY (`prd_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_products_update_by` FOREIGN KEY (`prd_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_products_delete_by` FOREIGN KEY (`prd_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Todo el stock vive en un lote: el lote interno (sin número ni vencimiento) es el único de un producto
-- que no maneja lotes. Un lote no se edita ni se borra.
CREATE TABLE `tbl_product_lots` (
  `plt_id` char(36) NOT NULL,
  `prd_id` char(36) NOT NULL,
  `plt_number` varchar(40) DEFAULT NULL,
  `plt_expiry_date` date DEFAULT NULL,
  `plt_is_default` tinyint(1) NOT NULL DEFAULT 0,
  `plt_default_key` char(36) GENERATED ALWAYS AS (IF(`plt_is_default` = 1, `prd_id`, NULL)) VIRTUAL,
  `plt_create_by` char(36) DEFAULT NULL,
  `plt_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`plt_id`),
  UNIQUE INDEX `uq_product_lots_product_lot` (`prd_id`, `plt_id`),
  UNIQUE INDEX `uq_product_lots_number` (`prd_id`, `plt_number`, `plt_expiry_date`),
  UNIQUE INDEX `uq_product_lots_default` (`plt_default_key`),
  INDEX `idx_product_lots_product_expiry` (`prd_id`, `plt_expiry_date`),
  CONSTRAINT `ck_product_lots_shape` CHECK (
    (`plt_is_default` = 1 AND `plt_number` IS NULL AND `plt_expiry_date` IS NULL)
    OR (`plt_is_default` = 0 AND `plt_number` IS NOT NULL AND `plt_expiry_date` IS NOT NULL)
  ),
  CONSTRAINT `tbl_product_lots_prd_id` FOREIGN KEY (`prd_id`) REFERENCES `tbl_products` (`prd_id`),
  CONSTRAINT `tbl_product_lots_create_by` FOREIGN KEY (`plt_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Entrada de compra: sus líneas son los movimientos ENTRY. Se anula completa (ACTIVE → VOIDED), con motivo.
CREATE TABLE `tbl_stock_entries` (
  `sen_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `sen_date` date NOT NULL,
  `sen_supplier` varchar(150) NOT NULL,
  `sen_supplier_tax_id` varchar(20) DEFAULT NULL,
  `sen_invoice_number` varchar(40) DEFAULT NULL,
  `sen_notes` varchar(500) DEFAULT NULL,
  `sen_state` varchar(10) NOT NULL DEFAULT 'ACTIVE',
  `sen_voided_at` timestamp NULL DEFAULT NULL,
  `sen_voided_by` char(36) DEFAULT NULL,
  `sen_void_reason` varchar(300) DEFAULT NULL,
  `sen_void_idempotency_key` char(36) DEFAULT NULL,
  `sen_void_idempotency_hash` char(64) DEFAULT NULL,
  `sen_create_by` char(36) DEFAULT NULL,
  `sen_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `sen_update_by` char(36) DEFAULT NULL,
  `sen_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sen_idempotency_key` char(36) DEFAULT NULL,
  `sen_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`sen_id`),
  UNIQUE INDEX `uq_stock_entries_clinic_entry` (`cli_id`, `sen_id`),
  UNIQUE INDEX `uq_stock_entries_idempotency_key` (`sen_idempotency_key`),
  UNIQUE INDEX `uq_stock_entries_void_idempotency_key` (`sen_void_idempotency_key`),
  INDEX `idx_stock_entries_clinic_date` (`cli_id`, `sen_date`),
  CONSTRAINT `ck_stock_entries_state` CHECK (`sen_state` IN ('ACTIVE', 'VOIDED')),
  CONSTRAINT `ck_stock_entries_voided` CHECK (
    (`sen_state` = 'VOIDED') = (`sen_voided_at` IS NOT NULL AND `sen_voided_by` IS NOT NULL AND `sen_void_reason` IS NOT NULL)
  ),
  CONSTRAINT `tbl_stock_entries_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_stock_entries_voided_by` FOREIGN KEY (`sen_voided_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_stock_entries_create_by` FOREIGN KEY (`sen_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_stock_entries_update_by` FOREIGN KEY (`sen_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Movimientos solo de inserción. El signo de la cantidad lo fija el tipo; el stock de un lote es la suma
-- de sus movimientos y nunca es negativo (bloqueo del producto + revalidación, DOM-15).
CREATE TABLE `tbl_stock_movements` (
  `smv_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `prd_id` char(36) NOT NULL,
  `plt_id` char(36) NOT NULL,
  `smv_type` varchar(20) NOT NULL,
  `smv_quantity` decimal(12,2) NOT NULL,
  `smv_unit_cost` decimal(18,2) DEFAULT NULL,
  `smv_reason` varchar(300) DEFAULT NULL,
  `sen_id` char(36) DEFAULT NULL,
  `clr_id` char(36) DEFAULT NULL,
  `smv_create_by` char(36) DEFAULT NULL,
  `smv_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `smv_idempotency_key` char(36) DEFAULT NULL,
  `smv_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`smv_id`),
  UNIQUE INDEX `uq_stock_movements_idempotency_key` (`smv_idempotency_key`),
  INDEX `idx_stock_movements_lot` (`plt_id`, `smv_quantity`),
  INDEX `idx_stock_movements_clinic_date` (`cli_id`, `smv_create_at`),
  INDEX `idx_stock_movements_product_date` (`prd_id`, `smv_create_at`),
  INDEX `idx_stock_movements_entry` (`cli_id`, `sen_id`),
  INDEX `idx_stock_movements_record` (`cli_id`, `clr_id`),
  CONSTRAINT `ck_stock_movements_type` CHECK (`smv_type` IN (
    'ENTRY', 'ENTRY_VOID', 'VACCINATION', 'VACCINATION_VOID', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_IN', 'ADJUST_OUT', 'WRITE_OFF'
  )),
  CONSTRAINT `ck_stock_movements_sign` CHECK (
    (`smv_type` IN ('ENTRY', 'VACCINATION_VOID', 'ADJUST_IN') AND `smv_quantity` > 0)
    OR (`smv_type` IN ('ENTRY_VOID', 'VACCINATION', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_OUT', 'WRITE_OFF') AND `smv_quantity` < 0)
  ),
  CONSTRAINT `ck_stock_movements_entry` CHECK ((`smv_type` IN ('ENTRY', 'ENTRY_VOID')) = (`sen_id` IS NOT NULL)),
  CONSTRAINT `ck_stock_movements_record` CHECK (
    (`smv_type` IN ('VACCINATION', 'VACCINATION_VOID') AND `clr_id` IS NOT NULL)
    OR `smv_type` = 'PATIENT_USE'
    OR (`smv_type` NOT IN ('VACCINATION', 'VACCINATION_VOID', 'PATIENT_USE') AND `clr_id` IS NULL)
  ),
  CONSTRAINT `ck_stock_movements_reason` CHECK (`smv_type` NOT IN ('ADJUST_IN', 'ADJUST_OUT', 'WRITE_OFF', 'ENTRY_VOID', 'VACCINATION_VOID') OR `smv_reason` IS NOT NULL),
  CONSTRAINT `ck_stock_movements_unit_cost` CHECK (`smv_unit_cost` IS NULL OR (`smv_type` = 'ENTRY' AND `smv_unit_cost` >= 0)),
  CONSTRAINT `tbl_stock_movements_product` FOREIGN KEY (`cli_id`, `prd_id`) REFERENCES `tbl_products` (`cli_id`, `prd_id`),
  CONSTRAINT `tbl_stock_movements_lot` FOREIGN KEY (`prd_id`, `plt_id`) REFERENCES `tbl_product_lots` (`prd_id`, `plt_id`),
  CONSTRAINT `tbl_stock_movements_entry` FOREIGN KEY (`cli_id`, `sen_id`) REFERENCES `tbl_stock_entries` (`cli_id`, `sen_id`),
  CONSTRAINT `tbl_stock_movements_record` FOREIGN KEY (`cli_id`, `clr_id`) REFERENCES `tbl_clinical_records` (`cli_id`, `clr_id`),
  CONSTRAINT `tbl_stock_movements_create_by` FOREIGN KEY (`smv_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

ALTER TABLE `tbl_vaccinations`
  ADD COLUMN `plt_id` char(36) DEFAULT NULL AFTER `vac_vaccine_other`,
  ADD CONSTRAINT `ck_vaccinations_lot_needs_vaccine` CHECK (`plt_id` IS NULL OR `vcn_id` IS NOT NULL),
  ADD CONSTRAINT `tbl_vaccinations_plt_id` FOREIGN KEY (`plt_id`) REFERENCES `tbl_product_lots` (`plt_id`);
