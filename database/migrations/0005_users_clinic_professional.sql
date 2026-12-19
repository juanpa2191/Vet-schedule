-- 0005_users_clinic_professional.sql
-- Qué hace:   cada usuario pertenece a una clínica (cli_id, alcance de datos, ADR-0005, decisión 2) y
--             guarda su tarjeta profesional (decisión 4).
-- Depende de: 0004_clinics.sql.
-- Asume:      los usuarios que ya existan pasan a la clínica sembrada en 0004 (en una instalación nueva
--             la tabla está vacía: el seed crea el administrador después de las migraciones).

ALTER TABLE `tbl_users`
  ADD COLUMN `cli_id` char(36) DEFAULT NULL AFTER `pro_id`,
  ADD COLUMN `use_professional_card` varchar(30) DEFAULT NULL AFTER `use_theme_mode`;

UPDATE `tbl_users` SET `cli_id` = '00000000-0000-7000-8000-0000000000c1' WHERE `cli_id` IS NULL;

ALTER TABLE `tbl_users`
  MODIFY COLUMN `cli_id` char(36) NOT NULL,
  ADD INDEX `idx_users_clinic_status` (`cli_id`, `sta_id`),
  ADD CONSTRAINT `tbl_users_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`);
