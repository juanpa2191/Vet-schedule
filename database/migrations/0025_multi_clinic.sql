-- 0025_multi_clinic.sql
-- Qué hace:   prepara varias clínicas (ADR-0015):
--             1. tbl_clinics recibe columnas de idempotencia (la plataforma crea clínicas, DATABASE_STANDARD regla 6).
--             2. Siembra la clínica reservada "Plataforma" con id fijo 00000000-0000-7000-8000-0000000000f0:
--                no atiende pacientes; sus usuarios administran las clínicas.
--             3. Perfiles por clínica (decisión 5): cli_id NOT NULL en tbl_profiles (los existentes pasan a la
--                clínica 0000000000c1), pro_base_key para reconocer los perfiles base (ADMIN, VET, AUX,
--                PLATFORM), nombre único por clínica y FK compuesta (cli_id, pro_id) desde tbl_users.
--             4. use_must_change_password: la contraseña temporal del primer usuario de una clínica nueva.
-- Depende de: 0004_clinics.sql, 0005_users_clinic_professional.sql, 0008_seed_vet_aux_profiles.sql.
-- Asume:      todos los perfiles existentes son de la clínica 0000000000c1 (la única hasta ahora).

ALTER TABLE `tbl_clinics`
  ADD COLUMN `cli_idempotency_key` char(36) DEFAULT NULL AFTER `cli_delete_at`,
  ADD COLUMN `cli_idempotency_hash` char(64) DEFAULT NULL AFTER `cli_idempotency_key`,
  ADD UNIQUE INDEX `uq_clinics_idempotency_key` (`cli_idempotency_key`);

INSERT INTO `tbl_clinics` (`cli_id`, `cli_name`, `cli_tax_id`, `cli_address`, `cli_city`, `cli_phone`, `cli_timezone`, `sta_id`) VALUES
  ('00000000-0000-7000-8000-0000000000f0', 'Plataforma', '000000000-0', 'No aplica', 'Medellín', '+57 0000000', 'America/Bogota', 1);

ALTER TABLE `tbl_profiles`
  ADD COLUMN `cli_id` char(36) DEFAULT NULL AFTER `pro_id`,
  ADD COLUMN `pro_base_key` varchar(20) DEFAULT NULL AFTER `pro_description`;

UPDATE `tbl_profiles` SET `cli_id` = '00000000-0000-7000-8000-0000000000c1';
UPDATE `tbl_profiles` SET `pro_base_key` = 'ADMIN' WHERE `pro_id` = '00000000-0000-7000-8000-000000000001';
UPDATE `tbl_profiles` SET `pro_base_key` = 'VET' WHERE `pro_id` = '00000000-0000-7000-8000-000000000002';
UPDATE `tbl_profiles` SET `pro_base_key` = 'AUX' WHERE `pro_id` = '00000000-0000-7000-8000-000000000003';

ALTER TABLE `tbl_profiles`
  MODIFY COLUMN `cli_id` char(36) NOT NULL,
  DROP INDEX `uq_profiles_name_active`,
  ADD UNIQUE INDEX `uq_profiles_clinic_name_active` (`cli_id`, `pro_name_active`),
  ADD UNIQUE INDEX `uq_profiles_clinic_profile` (`cli_id`, `pro_id`),
  ADD UNIQUE INDEX `uq_profiles_clinic_base_key` (`cli_id`, `pro_base_key`),
  ADD INDEX `idx_profiles_clinic_status_name` (`cli_id`, `sta_id`, `pro_name`),
  ADD CONSTRAINT `ck_profiles_base_key` CHECK (`pro_base_key` IS NULL OR `pro_base_key` IN ('ADMIN', 'VET', 'AUX', 'PLATFORM')),
  ADD CONSTRAINT `tbl_profiles_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`);

ALTER TABLE `tbl_users`
  ADD COLUMN `use_must_change_password` tinyint(1) NOT NULL DEFAULT 0 AFTER `use_professional_card`,
  DROP FOREIGN KEY `tbl_users_pro_id`,
  ADD INDEX `idx_users_clinic_profile` (`cli_id`, `pro_id`),
  ADD CONSTRAINT `tbl_users_profile` FOREIGN KEY (`cli_id`, `pro_id`) REFERENCES `tbl_profiles` (`cli_id`, `pro_id`);
