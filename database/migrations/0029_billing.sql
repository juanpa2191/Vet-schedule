-- 0029_billing.sql
-- Qué hace:   crea la caja y la facturación (ADR-0017):
--             1. tbl_municipalities: catálogo global de municipios con código DANE, que gestiona la
--                plataforma; el propietario y la clínica lo usan para facturar a nombre propio.
--             2. Datos fiscales del propietario (tipo de persona y municipio) y tratamiento de IVA del
--                producto (los existentes quedan en IVA_19).
--             3. tbl_services: servicios cobrables de cada clínica con precio final (IVA incluido).
--             4. tbl_billing_settings: datos fiscales de la clínica, modo de documento (recibo interno o
--                factura electrónica) y proveedor con sus credenciales cifradas (AES-256-GCM).
--             5. tbl_invoice_resolutions: numeración (recibos internos, notas internas, facturas y notas
--                crédito electrónicas); el número se asigna bajo bloqueo al confirmar.
--             6. tbl_cash_sessions y tbl_cash_movements: turno de caja por usuario con arqueo.
--             7. tbl_sales, tbl_sale_lines y tbl_sale_payments: venta abierta → pagada, inmutable.
--             8. tbl_credit_notes y tbl_credit_note_lines: devoluciones y correcciones.
--             9. tbl_electronic_documents: estado del envío de cada factura o nota al proveedor.
--            10. Movimientos de inventario SALE (venta) y SALE_RETURN (devolución), con su origen.
-- Depende de: 0013_owners_consents.sql, 0014_pets.sql, 0016_clinical_records.sql, 0027_inventory.sql.
-- Asume:      tablas nuevas; ck_stock_movements_type y _sign existen con los tipos de 0027.

-- 1. Municipios (código DANE de 5 dígitos). La semilla es parcial: la plataforma agrega el resto.
CREATE TABLE `tbl_municipalities` (
  `mun_id` char(36) NOT NULL,
  `mun_code` char(5) NOT NULL,
  `mun_name` varchar(100) NOT NULL,
  `mun_department` varchar(60) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `mun_code_active` char(5) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `mun_code`, NULL)) VIRTUAL,
  `mun_create_by` char(36) DEFAULT NULL,
  `mun_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `mun_update_by` char(36) DEFAULT NULL,
  `mun_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `mun_delete_by` char(36) DEFAULT NULL,
  `mun_delete_at` timestamp NULL DEFAULT NULL,
  `mun_idempotency_key` char(36) DEFAULT NULL,
  `mun_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`mun_id`),
  UNIQUE INDEX `uq_municipalities_code_active` (`mun_code_active`),
  UNIQUE INDEX `uq_municipalities_idempotency_key` (`mun_idempotency_key`),
  INDEX `idx_municipalities_status_name` (`sta_id`, `mun_name`),
  CONSTRAINT `ck_municipalities_code` CHECK (REGEXP_LIKE(`mun_code`, '^[0-9]{5}$')),
  CONSTRAINT `tbl_municipalities_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_municipalities_create_by` FOREIGN KEY (`mun_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_municipalities_update_by` FOREIGN KEY (`mun_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_municipalities_delete_by` FOREIGN KEY (`mun_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 2. Datos fiscales del propietario e IVA del producto.
ALTER TABLE `tbl_owners`
  ADD COLUMN `own_person_type` varchar(10) DEFAULT NULL AFTER `own_city`,
  ADD COLUMN `mun_id` char(36) DEFAULT NULL AFTER `own_person_type`,
  ADD CONSTRAINT `ck_owners_person_type` CHECK (`own_person_type` IS NULL OR `own_person_type` IN ('NATURAL', 'LEGAL')),
  ADD CONSTRAINT `tbl_owners_mun_id` FOREIGN KEY (`mun_id`) REFERENCES `tbl_municipalities` (`mun_id`);

ALTER TABLE `tbl_products`
  ADD COLUMN `prd_vat` varchar(10) NOT NULL DEFAULT 'IVA_19' AFTER `prd_sale_price`,
  ADD CONSTRAINT `ck_products_vat` CHECK (`prd_vat` IN ('IVA_19', 'IVA_5', 'EXEMPT', 'EXCLUDED'));

-- 3. Servicios cobrables de cada clínica. El precio es el final, con IVA incluido.
CREATE TABLE `tbl_services` (
  `svc_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `svc_name` varchar(120) NOT NULL,
  `svc_code` varchar(40) DEFAULT NULL,
  `svc_price` decimal(18,2) NOT NULL,
  `svc_vat` varchar(10) NOT NULL DEFAULT 'IVA_19',
  `svc_attention` varchar(20) DEFAULT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `svc_name_active` varchar(120) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `svc_name`, NULL)) VIRTUAL,
  `svc_create_by` char(36) DEFAULT NULL,
  `svc_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `svc_update_by` char(36) DEFAULT NULL,
  `svc_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `svc_delete_by` char(36) DEFAULT NULL,
  `svc_delete_at` timestamp NULL DEFAULT NULL,
  `svc_idempotency_key` char(36) DEFAULT NULL,
  `svc_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`svc_id`),
  UNIQUE INDEX `uq_services_clinic_service` (`cli_id`, `svc_id`),
  UNIQUE INDEX `uq_services_clinic_name_active` (`cli_id`, `svc_name_active`),
  UNIQUE INDEX `uq_services_idempotency_key` (`svc_idempotency_key`),
  INDEX `idx_services_clinic_status_name` (`cli_id`, `sta_id`, `svc_name`),
  INDEX `idx_services_clinic_attention` (`cli_id`, `svc_attention`),
  CONSTRAINT `ck_services_price` CHECK (`svc_price` >= 0),
  CONSTRAINT `ck_services_vat` CHECK (`svc_vat` IN ('IVA_19', 'IVA_5', 'EXEMPT', 'EXCLUDED')),
  CONSTRAINT `ck_services_attention` CHECK (`svc_attention` IS NULL OR `svc_attention` IN ('CONSULTATION', 'VACCINATION')),
  CONSTRAINT `tbl_services_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_services_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_services_create_by` FOREIGN KEY (`svc_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_services_update_by` FOREIGN KEY (`svc_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_services_delete_by` FOREIGN KEY (`svc_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 4. Configuración de facturación de cada clínica (una fila por clínica). Las credenciales del proveedor
--    se guardan cifradas y nunca vuelven a la pantalla.
CREATE TABLE `tbl_billing_settings` (
  `bst_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `bst_mode` varchar(12) NOT NULL DEFAULT 'INTERNAL',
  `bst_legal_name` varchar(150) DEFAULT NULL,
  `bst_person_type` varchar(10) DEFAULT NULL,
  `bst_vat_responsible` tinyint(1) NOT NULL DEFAULT 0,
  `bst_tax_responsibilities` varchar(60) DEFAULT NULL,
  `mun_id` char(36) DEFAULT NULL,
  `bst_address` varchar(200) DEFAULT NULL,
  `bst_email` varchar(150) DEFAULT NULL,
  `bst_provider` varchar(20) DEFAULT NULL,
  `bst_credentials_enc` varchar(4000) DEFAULT NULL,
  `bst_credentials_at` timestamp NULL DEFAULT NULL,
  `bst_tested_at` timestamp NULL DEFAULT NULL,
  `bst_test_ok` tinyint(1) DEFAULT NULL,
  `bst_create_by` char(36) DEFAULT NULL,
  `bst_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `bst_update_by` char(36) DEFAULT NULL,
  `bst_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`bst_id`),
  UNIQUE INDEX `uq_billing_settings_clinic` (`cli_id`),
  CONSTRAINT `ck_billing_settings_mode` CHECK (`bst_mode` IN ('INTERNAL', 'ELECTRONIC')),
  CONSTRAINT `ck_billing_settings_person_type` CHECK (`bst_person_type` IS NULL OR `bst_person_type` IN ('NATURAL', 'LEGAL')),
  CONSTRAINT `ck_billing_settings_vat_responsible` CHECK (`bst_vat_responsible` IN (0, 1)),
  CONSTRAINT `ck_billing_settings_provider` CHECK (`bst_provider` IS NULL OR `bst_provider` IN ('SIMULATED')),
  CONSTRAINT `ck_billing_settings_electronic` CHECK (
    `bst_mode` = 'INTERNAL'
    OR (`bst_provider` IS NOT NULL AND `bst_legal_name` IS NOT NULL AND `bst_person_type` IS NOT NULL AND `mun_id` IS NOT NULL AND `bst_address` IS NOT NULL AND `bst_email` IS NOT NULL)
  ),
  CONSTRAINT `tbl_billing_settings_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_billing_settings_mun_id` FOREIGN KEY (`mun_id`) REFERENCES `tbl_municipalities` (`mun_id`),
  CONSTRAINT `tbl_billing_settings_create_by` FOREIGN KEY (`bst_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_billing_settings_update_by` FOREIGN KEY (`bst_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 5. Numeraciones. RECEIPT e INTERNAL_CREDIT_NOTE las crea el sistema (prefijos RC y NC, sin vigencia);
--    INVOICE y CREDIT_NOTE las registra el Administrador con los datos de la resolución de la DIAN.
--    Una activa por tipo; una usada no se borra (se inactiva).
CREATE TABLE `tbl_invoice_resolutions` (
  `irs_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `irs_doc_type` varchar(25) NOT NULL,
  `irs_resolution_number` varchar(30) DEFAULT NULL,
  `irs_prefix` varchar(4) NOT NULL,
  `irs_from` int unsigned NOT NULL,
  `irs_to` int unsigned NOT NULL,
  `irs_valid_from` date DEFAULT NULL,
  `irs_valid_to` date DEFAULT NULL,
  `irs_technical_key` varchar(100) DEFAULT NULL,
  `irs_active` tinyint(1) NOT NULL DEFAULT 1,
  `irs_active_key` varchar(25) GENERATED ALWAYS AS (IF(`irs_active` = 1, `irs_doc_type`, NULL)) VIRTUAL,
  `irs_create_by` char(36) DEFAULT NULL,
  `irs_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `irs_update_by` char(36) DEFAULT NULL,
  `irs_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `irs_idempotency_key` char(36) DEFAULT NULL,
  `irs_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`irs_id`),
  UNIQUE INDEX `uq_invoice_resolutions_clinic_resolution` (`cli_id`, `irs_id`),
  UNIQUE INDEX `uq_invoice_resolutions_active` (`cli_id`, `irs_active_key`),
  UNIQUE INDEX `uq_invoice_resolutions_idempotency_key` (`irs_idempotency_key`),
  CONSTRAINT `ck_invoice_resolutions_doc_type` CHECK (`irs_doc_type` IN ('RECEIPT', 'INTERNAL_CREDIT_NOTE', 'INVOICE', 'CREDIT_NOTE')),
  CONSTRAINT `ck_invoice_resolutions_prefix` CHECK (REGEXP_LIKE(`irs_prefix`, '^[A-Z0-9]{1,4}$')),
  CONSTRAINT `ck_invoice_resolutions_range` CHECK (`irs_from` >= 1 AND `irs_from` <= `irs_to`),
  CONSTRAINT `ck_invoice_resolutions_validity` CHECK (`irs_valid_from` IS NULL OR `irs_valid_to` IS NULL OR `irs_valid_from` <= `irs_valid_to`),
  CONSTRAINT `ck_invoice_resolutions_invoice` CHECK (
    `irs_doc_type` <> 'INVOICE' OR (`irs_resolution_number` IS NOT NULL AND `irs_valid_from` IS NOT NULL AND `irs_valid_to` IS NOT NULL)
  ),
  CONSTRAINT `ck_invoice_resolutions_active` CHECK (`irs_active` IN (0, 1)),
  CONSTRAINT `tbl_invoice_resolutions_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_invoice_resolutions_create_by` FOREIGN KEY (`irs_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_invoice_resolutions_update_by` FOREIGN KEY (`irs_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 6. Turno de caja por usuario: un turno abierto por usuario (csh_open_key). El esperado del cierre se
--    calcula desde los pagos y movimientos; se guardan el contado, el esperado y la diferencia como acta.
CREATE TABLE `tbl_cash_sessions` (
  `csh_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `use_id` char(36) NOT NULL,
  `csh_state` varchar(10) NOT NULL DEFAULT 'OPEN',
  `csh_opening_amount` decimal(18,2) NOT NULL,
  `csh_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `csh_open_key` char(36) GENERATED ALWAYS AS (IF(`csh_state` = 'OPEN', `use_id`, NULL)) VIRTUAL,
  `csh_closed_at` timestamp NULL DEFAULT NULL,
  `csh_closed_by` char(36) DEFAULT NULL,
  `csh_counted_amount` decimal(18,2) DEFAULT NULL,
  `csh_expected_amount` decimal(18,2) DEFAULT NULL,
  `csh_difference` decimal(18,2) DEFAULT NULL,
  `csh_close_reason` varchar(300) DEFAULT NULL,
  `csh_close_idempotency_key` char(36) DEFAULT NULL,
  `csh_close_idempotency_hash` char(64) DEFAULT NULL,
  `csh_create_by` char(36) DEFAULT NULL,
  `csh_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `csh_update_by` char(36) DEFAULT NULL,
  `csh_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `csh_idempotency_key` char(36) DEFAULT NULL,
  `csh_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`csh_id`),
  UNIQUE INDEX `uq_cash_sessions_clinic_session` (`cli_id`, `csh_id`),
  UNIQUE INDEX `uq_cash_sessions_open_user` (`cli_id`, `csh_open_key`),
  UNIQUE INDEX `uq_cash_sessions_idempotency_key` (`csh_idempotency_key`),
  UNIQUE INDEX `uq_cash_sessions_close_idempotency_key` (`csh_close_idempotency_key`),
  INDEX `idx_cash_sessions_clinic_opened` (`cli_id`, `csh_opened_at`),
  CONSTRAINT `ck_cash_sessions_state` CHECK (`csh_state` IN ('OPEN', 'CLOSED')),
  CONSTRAINT `ck_cash_sessions_opening` CHECK (`csh_opening_amount` >= 0),
  CONSTRAINT `ck_cash_sessions_closed` CHECK (
    (`csh_state` = 'CLOSED') = (`csh_closed_at` IS NOT NULL AND `csh_closed_by` IS NOT NULL AND `csh_counted_amount` IS NOT NULL
      AND `csh_expected_amount` IS NOT NULL AND `csh_difference` IS NOT NULL)
  ),
  CONSTRAINT `ck_cash_sessions_counted` CHECK (`csh_counted_amount` IS NULL OR `csh_counted_amount` >= 0),
  CONSTRAINT `tbl_cash_sessions_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_cash_sessions_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_cash_sessions_closed_by` FOREIGN KEY (`csh_closed_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_cash_sessions_create_by` FOREIGN KEY (`csh_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_cash_sessions_update_by` FOREIGN KEY (`csh_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Ingresos y egresos manuales de efectivo, con motivo. Solo de inserción.
CREATE TABLE `tbl_cash_movements` (
  `cmv_id` char(36) NOT NULL,
  `csh_id` char(36) NOT NULL,
  `cmv_type` varchar(5) NOT NULL,
  `cmv_amount` decimal(18,2) NOT NULL,
  `cmv_reason` varchar(300) NOT NULL,
  `cmv_create_by` char(36) DEFAULT NULL,
  `cmv_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `cmv_idempotency_key` char(36) DEFAULT NULL,
  `cmv_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`cmv_id`),
  UNIQUE INDEX `uq_cash_movements_idempotency_key` (`cmv_idempotency_key`),
  INDEX `idx_cash_movements_session` (`csh_id`, `cmv_create_at`),
  CONSTRAINT `ck_cash_movements_type` CHECK (`cmv_type` IN ('IN', 'OUT')),
  CONSTRAINT `ck_cash_movements_amount` CHECK (`cmv_amount` > 0),
  CONSTRAINT `tbl_cash_movements_csh_id` FOREIGN KEY (`csh_id`) REFERENCES `tbl_cash_sessions` (`csh_id`),
  CONSTRAINT `tbl_cash_movements_create_by` FOREIGN KEY (`cmv_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 7. Ventas. Abierta (OPEN) se edita; pagada (PAID) tiene número, totales y turno y no cambia; una
--    abierta se descarta (DISCARDED) sin número.
CREATE TABLE `tbl_sales` (
  `sal_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `sal_state` varchar(10) NOT NULL DEFAULT 'OPEN',
  `sal_buyer_type` varchar(15) NOT NULL DEFAULT 'FINAL_CONSUMER',
  `own_id` char(36) DEFAULT NULL,
  `pet_id` char(36) DEFAULT NULL,
  `sal_notes` varchar(500) DEFAULT NULL,
  `sal_doc_type` varchar(10) DEFAULT NULL,
  `irs_id` char(36) DEFAULT NULL,
  `sal_doc_prefix` varchar(4) DEFAULT NULL,
  `sal_doc_number` int unsigned DEFAULT NULL,
  `sal_subtotal` decimal(18,2) DEFAULT NULL,
  `sal_discount_total` decimal(18,2) DEFAULT NULL,
  `sal_vat_total` decimal(18,2) DEFAULT NULL,
  `sal_total` decimal(18,2) DEFAULT NULL,
  `sal_change` decimal(18,2) DEFAULT NULL,
  `csh_id` char(36) DEFAULT NULL,
  `sal_paid_at` timestamp NULL DEFAULT NULL,
  `sal_paid_by` char(36) DEFAULT NULL,
  `sal_discarded_at` timestamp NULL DEFAULT NULL,
  `sal_discarded_by` char(36) DEFAULT NULL,
  `sal_discard_reason` varchar(300) DEFAULT NULL,
  `sal_confirm_idempotency_key` char(36) DEFAULT NULL,
  `sal_confirm_idempotency_hash` char(64) DEFAULT NULL,
  `sal_create_by` char(36) DEFAULT NULL,
  `sal_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `sal_update_by` char(36) DEFAULT NULL,
  `sal_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sal_idempotency_key` char(36) DEFAULT NULL,
  `sal_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`sal_id`),
  UNIQUE INDEX `uq_sales_clinic_sale` (`cli_id`, `sal_id`),
  UNIQUE INDEX `uq_sales_clinic_number` (`cli_id`, `sal_doc_prefix`, `sal_doc_number`),
  UNIQUE INDEX `uq_sales_idempotency_key` (`sal_idempotency_key`),
  UNIQUE INDEX `uq_sales_confirm_idempotency_key` (`sal_confirm_idempotency_key`),
  INDEX `idx_sales_clinic_state_paid` (`cli_id`, `sal_state`, `sal_paid_at`),
  INDEX `idx_sales_clinic_owner` (`cli_id`, `own_id`),
  INDEX `idx_sales_clinic_session` (`cli_id`, `csh_id`),
  CONSTRAINT `ck_sales_state` CHECK (`sal_state` IN ('OPEN', 'PAID', 'DISCARDED')),
  CONSTRAINT `ck_sales_buyer_type` CHECK (`sal_buyer_type` IN ('FINAL_CONSUMER', 'OWNER')),
  CONSTRAINT `ck_sales_buyer_owner` CHECK (`sal_buyer_type` = 'FINAL_CONSUMER' OR `own_id` IS NOT NULL),
  CONSTRAINT `ck_sales_doc_type` CHECK (`sal_doc_type` IS NULL OR `sal_doc_type` IN ('RECEIPT', 'INVOICE')),
  CONSTRAINT `ck_sales_paid` CHECK (
    (`sal_state` = 'PAID') = (`sal_doc_type` IS NOT NULL AND `irs_id` IS NOT NULL AND `sal_doc_prefix` IS NOT NULL AND `sal_doc_number` IS NOT NULL
      AND `sal_total` IS NOT NULL AND `sal_subtotal` IS NOT NULL AND `sal_vat_total` IS NOT NULL AND `sal_discount_total` IS NOT NULL
      AND `sal_change` IS NOT NULL AND `csh_id` IS NOT NULL AND `sal_paid_at` IS NOT NULL AND `sal_paid_by` IS NOT NULL)
  ),
  CONSTRAINT `ck_sales_discarded` CHECK (
    (`sal_state` = 'DISCARDED') = (`sal_discarded_at` IS NOT NULL AND `sal_discarded_by` IS NOT NULL AND `sal_discard_reason` IS NOT NULL)
  ),
  CONSTRAINT `ck_sales_amounts` CHECK (
    (`sal_total` IS NULL OR `sal_total` > 0) AND (`sal_change` IS NULL OR `sal_change` >= 0)
    AND (`sal_vat_total` IS NULL OR `sal_vat_total` >= 0) AND (`sal_discount_total` IS NULL OR `sal_discount_total` >= 0)
  ),
  CONSTRAINT `tbl_sales_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_sales_owner` FOREIGN KEY (`cli_id`, `own_id`) REFERENCES `tbl_owners` (`cli_id`, `own_id`),
  CONSTRAINT `tbl_sales_pet` FOREIGN KEY (`cli_id`, `pet_id`) REFERENCES `tbl_pets` (`cli_id`, `pet_id`),
  CONSTRAINT `tbl_sales_resolution` FOREIGN KEY (`cli_id`, `irs_id`) REFERENCES `tbl_invoice_resolutions` (`cli_id`, `irs_id`),
  CONSTRAINT `tbl_sales_session` FOREIGN KEY (`cli_id`, `csh_id`) REFERENCES `tbl_cash_sessions` (`cli_id`, `csh_id`),
  CONSTRAINT `tbl_sales_paid_by` FOREIGN KEY (`sal_paid_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_sales_discarded_by` FOREIGN KEY (`sal_discarded_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_sales_create_by` FOREIGN KEY (`sal_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_sales_update_by` FOREIGN KEY (`sal_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Líneas: servicio o producto. Llevan cli_id para sostener las FK compuestas al servicio, al producto y
-- a la atención. La tarifa, la base, el IVA y el total se recalculan en cada guardado de la venta abierta
-- y quedan fijos al pagarla. sln_charged_clr = atención cobrada (una sola vez entre ventas pagadas).
CREATE TABLE `tbl_sale_lines` (
  `sln_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `sal_id` char(36) NOT NULL,
  `sln_order` smallint NOT NULL,
  `sln_kind` varchar(10) NOT NULL,
  `svc_id` char(36) DEFAULT NULL,
  `prd_id` char(36) DEFAULT NULL,
  `plt_id` char(36) DEFAULT NULL,
  `clr_id` char(36) DEFAULT NULL,
  `sln_description` varchar(200) NOT NULL,
  `sln_quantity` decimal(12,2) NOT NULL,
  `sln_unit_price` decimal(18,2) NOT NULL,
  `sln_discount` decimal(18,2) NOT NULL DEFAULT 0.00,
  `sln_vat` varchar(10) NOT NULL,
  `sln_vat_rate` decimal(5,2) NOT NULL,
  `sln_base` decimal(18,2) NOT NULL,
  `sln_vat_amount` decimal(18,2) NOT NULL,
  `sln_total` decimal(18,2) NOT NULL,
  `sln_moves_stock` tinyint(1) NOT NULL DEFAULT 0,
  `sln_charged_clr` char(36) DEFAULT NULL,
  PRIMARY KEY (`sln_id`),
  UNIQUE INDEX `uq_sale_lines_clinic_line` (`cli_id`, `sln_id`),
  UNIQUE INDEX `uq_sale_lines_order` (`sal_id`, `sln_order`),
  UNIQUE INDEX `uq_sale_lines_charged_attention` (`sln_charged_clr`),
  INDEX `idx_sale_lines_clinic_sale` (`cli_id`, `sal_id`),
  INDEX `idx_sale_lines_clinic_record` (`cli_id`, `clr_id`),
  CONSTRAINT `ck_sale_lines_kind` CHECK (
    (`sln_kind` = 'SERVICE' AND `svc_id` IS NOT NULL AND `prd_id` IS NULL AND `plt_id` IS NULL)
    OR (`sln_kind` = 'PRODUCT' AND `prd_id` IS NOT NULL AND `svc_id` IS NULL)
  ),
  CONSTRAINT `ck_sale_lines_moves_stock` CHECK (`sln_moves_stock` = 0 OR (`sln_kind` = 'PRODUCT' AND `plt_id` IS NOT NULL)),
  CONSTRAINT `ck_sale_lines_charged` CHECK (`sln_charged_clr` IS NULL OR `sln_charged_clr` = `clr_id`),
  CONSTRAINT `ck_sale_lines_amounts` CHECK (
    `sln_quantity` > 0 AND `sln_unit_price` >= 0 AND `sln_discount` >= 0 AND `sln_base` >= 0 AND `sln_vat_amount` >= 0
    AND `sln_total` >= 0 AND `sln_total` = `sln_base` + `sln_vat_amount`
  ),
  CONSTRAINT `ck_sale_lines_vat` CHECK (`sln_vat` IN ('IVA_19', 'IVA_5', 'EXEMPT', 'EXCLUDED')),
  CONSTRAINT `tbl_sale_lines_sale` FOREIGN KEY (`cli_id`, `sal_id`) REFERENCES `tbl_sales` (`cli_id`, `sal_id`),
  CONSTRAINT `tbl_sale_lines_service` FOREIGN KEY (`cli_id`, `svc_id`) REFERENCES `tbl_services` (`cli_id`, `svc_id`),
  CONSTRAINT `tbl_sale_lines_product` FOREIGN KEY (`cli_id`, `prd_id`) REFERENCES `tbl_products` (`cli_id`, `prd_id`),
  CONSTRAINT `tbl_sale_lines_lot` FOREIGN KEY (`prd_id`, `plt_id`) REFERENCES `tbl_product_lots` (`prd_id`, `plt_id`),
  CONSTRAINT `tbl_sale_lines_record` FOREIGN KEY (`cli_id`, `clr_id`) REFERENCES `tbl_clinical_records` (`cli_id`, `clr_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Pagos de una venta pagada, cada uno en el turno de quien cobró. Solo de inserción.
CREATE TABLE `tbl_sale_payments` (
  `spy_id` char(36) NOT NULL,
  `sal_id` char(36) NOT NULL,
  `csh_id` char(36) NOT NULL,
  `spy_method` varchar(15) NOT NULL,
  `spy_amount` decimal(18,2) NOT NULL,
  `spy_reference` varchar(60) DEFAULT NULL,
  `spy_create_by` char(36) DEFAULT NULL,
  `spy_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`spy_id`),
  INDEX `idx_sale_payments_sale` (`sal_id`),
  INDEX `idx_sale_payments_session` (`csh_id`, `spy_method`),
  CONSTRAINT `ck_sale_payments_method` CHECK (`spy_method` IN ('CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'OTHER')),
  CONSTRAINT `ck_sale_payments_amount` CHECK (`spy_amount` > 0),
  CONSTRAINT `tbl_sale_payments_sal_id` FOREIGN KEY (`sal_id`) REFERENCES `tbl_sales` (`sal_id`),
  CONSTRAINT `tbl_sale_payments_csh_id` FOREIGN KEY (`csh_id`) REFERENCES `tbl_cash_sessions` (`csh_id`),
  CONSTRAINT `tbl_sale_payments_create_by` FOREIGN KEY (`spy_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 8. Notas crédito: corrigen o devuelven una venta pagada, total o parcialmente, con su reembolso.
CREATE TABLE `tbl_credit_notes` (
  `cnt_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `sal_id` char(36) NOT NULL,
  `cnt_concept` varchar(20) NOT NULL,
  `cnt_reason` varchar(300) NOT NULL,
  `cnt_doc_type` varchar(25) NOT NULL,
  `irs_id` char(36) NOT NULL,
  `cnt_doc_prefix` varchar(4) NOT NULL,
  `cnt_doc_number` int unsigned NOT NULL,
  `cnt_subtotal` decimal(18,2) NOT NULL,
  `cnt_vat_total` decimal(18,2) NOT NULL,
  `cnt_total` decimal(18,2) NOT NULL,
  `cnt_refund_method` varchar(15) NOT NULL,
  `csh_id` char(36) DEFAULT NULL,
  `cnt_create_by` char(36) DEFAULT NULL,
  `cnt_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `cnt_idempotency_key` char(36) DEFAULT NULL,
  `cnt_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`cnt_id`),
  UNIQUE INDEX `uq_credit_notes_clinic_note` (`cli_id`, `cnt_id`),
  UNIQUE INDEX `uq_credit_notes_clinic_number` (`cli_id`, `cnt_doc_prefix`, `cnt_doc_number`),
  UNIQUE INDEX `uq_credit_notes_idempotency_key` (`cnt_idempotency_key`),
  INDEX `idx_credit_notes_clinic_sale` (`cli_id`, `sal_id`),
  INDEX `idx_credit_notes_session` (`csh_id`),
  CONSTRAINT `ck_credit_notes_concept` CHECK (`cnt_concept` IN ('RETURN', 'CANCELLATION', 'DISCOUNT', 'PRICE_ADJUSTMENT')),
  CONSTRAINT `ck_credit_notes_doc_type` CHECK (`cnt_doc_type` IN ('INTERNAL_CREDIT_NOTE', 'CREDIT_NOTE')),
  CONSTRAINT `ck_credit_notes_refund_method` CHECK (`cnt_refund_method` IN ('CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'OTHER')),
  CONSTRAINT `ck_credit_notes_cash` CHECK ((`cnt_refund_method` = 'CASH') = (`csh_id` IS NOT NULL)),
  CONSTRAINT `ck_credit_notes_amounts` CHECK (`cnt_total` > 0 AND `cnt_subtotal` >= 0 AND `cnt_vat_total` >= 0 AND `cnt_total` = `cnt_subtotal` + `cnt_vat_total`),
  CONSTRAINT `tbl_credit_notes_sale` FOREIGN KEY (`cli_id`, `sal_id`) REFERENCES `tbl_sales` (`cli_id`, `sal_id`),
  CONSTRAINT `tbl_credit_notes_resolution` FOREIGN KEY (`cli_id`, `irs_id`) REFERENCES `tbl_invoice_resolutions` (`cli_id`, `irs_id`),
  CONSTRAINT `tbl_credit_notes_session` FOREIGN KEY (`cli_id`, `csh_id`) REFERENCES `tbl_cash_sessions` (`cli_id`, `csh_id`),
  CONSTRAINT `tbl_credit_notes_create_by` FOREIGN KEY (`cnt_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_credit_note_lines` (
  `cnl_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `cnt_id` char(36) NOT NULL,
  `sln_id` char(36) NOT NULL,
  `cnl_quantity` decimal(12,2) DEFAULT NULL,
  `cnl_base` decimal(18,2) NOT NULL,
  `cnl_vat_amount` decimal(18,2) NOT NULL,
  `cnl_total` decimal(18,2) NOT NULL,
  `cnl_restock` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`cnl_id`),
  UNIQUE INDEX `uq_credit_note_lines_line` (`cnt_id`, `sln_id`),
  INDEX `idx_credit_note_lines_clinic_line` (`cli_id`, `sln_id`),
  CONSTRAINT `ck_credit_note_lines_amounts` CHECK (
    `cnl_total` > 0 AND `cnl_base` >= 0 AND `cnl_vat_amount` >= 0 AND `cnl_total` = `cnl_base` + `cnl_vat_amount`
    AND (`cnl_quantity` IS NULL OR `cnl_quantity` > 0)
  ),
  CONSTRAINT `ck_credit_note_lines_restock` CHECK (`cnl_restock` = 0 OR `cnl_quantity` IS NOT NULL),
  CONSTRAINT `tbl_credit_note_lines_note` FOREIGN KEY (`cli_id`, `cnt_id`) REFERENCES `tbl_credit_notes` (`cli_id`, `cnt_id`),
  CONSTRAINT `tbl_credit_note_lines_line` FOREIGN KEY (`cli_id`, `sln_id`) REFERENCES `tbl_sale_lines` (`cli_id`, `sln_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 9. Documentos electrónicos: uno por factura y uno por nota crédito electrónica. Se crean PENDING en la
--    transacción del cobro y se envían al proveedor después del commit (ASYNC_OPERATION).
CREATE TABLE `tbl_electronic_documents` (
  `edc_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `edc_type` varchar(15) NOT NULL,
  `sal_id` char(36) DEFAULT NULL,
  `cnt_id` char(36) DEFAULT NULL,
  `edc_number` varchar(20) NOT NULL,
  `edc_status` varchar(12) NOT NULL DEFAULT 'PENDING',
  `edc_provider` varchar(20) NOT NULL,
  `edc_provider_ref` varchar(100) DEFAULT NULL,
  `edc_cufe` varchar(120) DEFAULT NULL,
  `edc_attempts` int unsigned NOT NULL DEFAULT 0,
  `edc_last_attempt_at` timestamp NULL DEFAULT NULL,
  `edc_accepted_at` timestamp NULL DEFAULT NULL,
  `edc_messages` varchar(2000) DEFAULT NULL,
  `edc_pdf_url` varchar(500) DEFAULT NULL,
  `edc_xml_url` varchar(500) DEFAULT NULL,
  `edc_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `edc_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`edc_id`),
  UNIQUE INDEX `uq_electronic_documents_sale` (`cli_id`, `sal_id`),
  UNIQUE INDEX `uq_electronic_documents_note` (`cli_id`, `cnt_id`),
  UNIQUE INDEX `uq_electronic_documents_number` (`cli_id`, `edc_type`, `edc_number`),
  INDEX `idx_electronic_documents_clinic_status` (`cli_id`, `edc_status`, `edc_update_at`),
  CONSTRAINT `ck_electronic_documents_type` CHECK (
    (`edc_type` = 'INVOICE' AND `sal_id` IS NOT NULL AND `cnt_id` IS NULL)
    OR (`edc_type` = 'CREDIT_NOTE' AND `cnt_id` IS NOT NULL AND `sal_id` IS NULL)
  ),
  CONSTRAINT `ck_electronic_documents_status` CHECK (`edc_status` IN ('PENDING', 'ACCEPTED', 'REJECTED', 'SEND_ERROR')),
  CONSTRAINT `ck_electronic_documents_accepted` CHECK ((`edc_status` = 'ACCEPTED') = (`edc_cufe` IS NOT NULL AND `edc_accepted_at` IS NOT NULL)),
  CONSTRAINT `tbl_electronic_documents_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_electronic_documents_sale` FOREIGN KEY (`cli_id`, `sal_id`) REFERENCES `tbl_sales` (`cli_id`, `sal_id`),
  CONSTRAINT `tbl_electronic_documents_note` FOREIGN KEY (`cli_id`, `cnt_id`) REFERENCES `tbl_credit_notes` (`cli_id`, `cnt_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 10. Venta y devolución en el inventario (cambia ADR-0016): SALE resta con su venta de origen y
--     SALE_RETURN suma con su nota crédito. DISPENSE queda para entregas sin cobro.
ALTER TABLE `tbl_stock_movements`
  ADD COLUMN `sal_id` char(36) DEFAULT NULL AFTER `clr_id`,
  ADD COLUMN `cnt_id` char(36) DEFAULT NULL AFTER `sal_id`,
  DROP CHECK `ck_stock_movements_type`,
  DROP CHECK `ck_stock_movements_sign`;

ALTER TABLE `tbl_stock_movements`
  ADD INDEX `idx_stock_movements_sale` (`cli_id`, `sal_id`),
  ADD INDEX `idx_stock_movements_note` (`cli_id`, `cnt_id`),
  ADD CONSTRAINT `ck_stock_movements_type` CHECK (`smv_type` IN (
    'ENTRY', 'ENTRY_VOID', 'VACCINATION', 'VACCINATION_VOID', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_IN', 'ADJUST_OUT', 'WRITE_OFF',
    'SALE', 'SALE_RETURN'
  )),
  ADD CONSTRAINT `ck_stock_movements_sign` CHECK (
    (`smv_type` IN ('ENTRY', 'VACCINATION_VOID', 'ADJUST_IN', 'SALE_RETURN') AND `smv_quantity` > 0)
    OR (`smv_type` IN ('ENTRY_VOID', 'VACCINATION', 'PATIENT_USE', 'INTERNAL_USE', 'DISPENSE', 'ADJUST_OUT', 'WRITE_OFF', 'SALE') AND `smv_quantity` < 0)
  ),
  ADD CONSTRAINT `ck_stock_movements_sale` CHECK ((`smv_type` = 'SALE') = (`sal_id` IS NOT NULL)),
  ADD CONSTRAINT `ck_stock_movements_credit_note` CHECK ((`smv_type` = 'SALE_RETURN') = (`cnt_id` IS NOT NULL)),
  ADD CONSTRAINT `tbl_stock_movements_sale` FOREIGN KEY (`cli_id`, `sal_id`) REFERENCES `tbl_sales` (`cli_id`, `sal_id`),
  ADD CONSTRAINT `tbl_stock_movements_note` FOREIGN KEY (`cli_id`, `cnt_id`) REFERENCES `tbl_credit_notes` (`cli_id`, `cnt_id`);
