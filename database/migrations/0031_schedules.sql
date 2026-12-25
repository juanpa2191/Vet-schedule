-- 0031_schedules.sql
-- Qué hace:   horario de atención y disponibilidad (ADR-0019):
--             1. tbl_clinic_hours: tramos semanales de la clínica en hora local (día 1 = lunes … 7 =
--                domingo, 8 = festivo de Colombia). Guardar el horario reemplaza todos los tramos.
--             2. tbl_clinic_closures: cierres puntuales de la clínica, día completo o un tramo.
--             3. tbl_vet_hours: horario propio de un veterinario (sin filas = el de la clínica).
--             4. tbl_vet_absences: ausencias de un veterinario (vacaciones, permisos), en UTC.
--             5. apt_outside_hours en tbl_appointments: cita agendada fuera de horario como urgencia.
--             6. cli_hours_reviewed_at en tbl_clinics: null mientras la clínica no guarde su horario.
--             7. Horario inicial de cada clínica existente salvo la Plataforma: lunes a viernes de 8:00 a
--                18:00 y sábado de 8:00 a 12:00 (decisión 7: toda clínica tiene horario laboral).
--             Los cruces entre tramos de un mismo día no caben en un CHECK: los valida el service bajo el
--             bloqueo de la clínica o del veterinario.
-- Depende de: 0023_appointments.sql, 0025_multi_clinic.sql.
-- Asume:      tablas nuevas; la clínica Plataforma tiene el id 00000000-0000-7000-8000-0000000000f0.

ALTER TABLE `tbl_clinics`
  ADD COLUMN `cli_hours_reviewed_at` timestamp NULL DEFAULT NULL AFTER `cli_inventory_expiry_days`;

ALTER TABLE `tbl_appointments`
  ADD COLUMN `apt_outside_hours` tinyint(1) NOT NULL DEFAULT 0 AFTER `apt_cancel_reason`,
  ADD CONSTRAINT `ck_appointments_outside_hours` CHECK (`apt_outside_hours` IN (0, 1));

CREATE TABLE `tbl_clinic_hours` (
  `chr_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `chr_weekday` tinyint NOT NULL,
  `chr_open` time NOT NULL,
  `chr_close` time NOT NULL,
  `chr_create_by` char(36) DEFAULT NULL,
  `chr_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`chr_id`),
  INDEX `idx_clinic_hours_clinic_weekday` (`cli_id`, `chr_weekday`, `chr_open`),
  CONSTRAINT `ck_clinic_hours_weekday` CHECK (`chr_weekday` BETWEEN 1 AND 8),
  CONSTRAINT `ck_clinic_hours_range` CHECK (`chr_open` < `chr_close`),
  CONSTRAINT `tbl_clinic_hours_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_clinic_hours_create_by` FOREIGN KEY (`chr_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_clinic_closures` (
  `ccl_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `ccl_date` date NOT NULL,
  `ccl_open` time DEFAULT NULL,
  `ccl_close` time DEFAULT NULL,
  `ccl_reason` varchar(120) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `ccl_create_by` char(36) DEFAULT NULL,
  `ccl_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `ccl_update_by` char(36) DEFAULT NULL,
  `ccl_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `ccl_delete_by` char(36) DEFAULT NULL,
  `ccl_delete_at` timestamp NULL DEFAULT NULL,
  `ccl_idempotency_key` char(36) DEFAULT NULL,
  `ccl_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`ccl_id`),
  UNIQUE INDEX `uq_clinic_closures_idempotency_key` (`ccl_idempotency_key`),
  INDEX `idx_clinic_closures_clinic_date` (`cli_id`, `sta_id`, `ccl_date`),
  -- Día completo (las dos horas vacías) o un tramo con apertura antes del cierre.
  CONSTRAINT `ck_clinic_closures_range` CHECK ((`ccl_open` IS NULL AND `ccl_close` IS NULL) OR (`ccl_open` IS NOT NULL AND `ccl_close` IS NOT NULL AND `ccl_open` < `ccl_close`)),
  CONSTRAINT `ck_clinic_closures_status` CHECK (`sta_id` IN (1, 3)),
  CONSTRAINT `tbl_clinic_closures_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_clinic_closures_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_clinic_closures_create_by` FOREIGN KEY (`ccl_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinic_closures_update_by` FOREIGN KEY (`ccl_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_clinic_closures_delete_by` FOREIGN KEY (`ccl_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_vet_hours` (
  `vhr_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `use_id_vet` char(36) NOT NULL,
  `vhr_weekday` tinyint NOT NULL,
  `vhr_open` time NOT NULL,
  `vhr_close` time NOT NULL,
  `vhr_create_by` char(36) DEFAULT NULL,
  `vhr_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`vhr_id`),
  INDEX `idx_vet_hours_clinic_vet_weekday` (`cli_id`, `use_id_vet`, `vhr_weekday`, `vhr_open`),
  CONSTRAINT `ck_vet_hours_weekday` CHECK (`vhr_weekday` BETWEEN 1 AND 8),
  CONSTRAINT `ck_vet_hours_range` CHECK (`vhr_open` < `vhr_close`),
  CONSTRAINT `tbl_vet_hours_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_vet_hours_vet` FOREIGN KEY (`use_id_vet`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vet_hours_create_by` FOREIGN KEY (`vhr_create_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `tbl_vet_absences` (
  `vab_id` char(36) NOT NULL,
  `cli_id` char(36) NOT NULL,
  `use_id_vet` char(36) NOT NULL,
  `vab_start` timestamp NOT NULL,
  `vab_end` timestamp NOT NULL,
  `vab_reason` varchar(120) NOT NULL,
  `sta_id` int NOT NULL DEFAULT 1,
  `vab_create_by` char(36) DEFAULT NULL,
  `vab_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `vab_update_by` char(36) DEFAULT NULL,
  `vab_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `vab_delete_by` char(36) DEFAULT NULL,
  `vab_delete_at` timestamp NULL DEFAULT NULL,
  `vab_idempotency_key` char(36) DEFAULT NULL,
  `vab_idempotency_hash` char(64) DEFAULT NULL,
  PRIMARY KEY (`vab_id`),
  UNIQUE INDEX `uq_vet_absences_idempotency_key` (`vab_idempotency_key`),
  INDEX `idx_vet_absences_clinic_vet_start` (`cli_id`, `use_id_vet`, `sta_id`, `vab_start`),
  CONSTRAINT `ck_vet_absences_range` CHECK (`vab_start` < `vab_end`),
  CONSTRAINT `ck_vet_absences_status` CHECK (`sta_id` IN (1, 3)),
  CONSTRAINT `tbl_vet_absences_cli_id` FOREIGN KEY (`cli_id`) REFERENCES `tbl_clinics` (`cli_id`),
  CONSTRAINT `tbl_vet_absences_vet` FOREIGN KEY (`use_id_vet`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vet_absences_sta_id` FOREIGN KEY (`sta_id`) REFERENCES `tbl_status` (`sta_id`),
  CONSTRAINT `tbl_vet_absences_create_by` FOREIGN KEY (`vab_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vet_absences_update_by` FOREIGN KEY (`vab_update_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_vet_absences_delete_by` FOREIGN KEY (`vab_delete_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Horario inicial de las clínicas que ya existen (no de la Plataforma, que no atiende): L–V 8–18, sábado 8–12.
-- Ids UUID v7 (ADR-0014) armados aquí: milisegundos actuales + versión 7 + variante + aleatorio.
SET @schedules_ms = LPAD(LOWER(HEX(FLOOR(UNIX_TIMESTAMP(NOW(3)) * 1000))), 12, '0');

INSERT INTO `tbl_clinic_hours` (`chr_id`, `cli_id`, `chr_weekday`, `chr_open`, `chr_close`)
SELECT
  CONCAT(SUBSTR(@schedules_ms, 1, 8), '-', SUBSTR(@schedules_ms, 9, 4), '-7', SUBSTR(x.`rnd`, 1, 3), '-',
         SUBSTR('89ab', 1 + (ASCII(SUBSTR(x.`rnd`, 4, 1)) % 4), 1), SUBSTR(x.`rnd`, 5, 3), '-', SUBSTR(x.`rnd`, 8, 12)),
  x.`cli_id`, x.`weekday`, x.`open_at`, x.`close_at`
FROM (
  SELECT c.`cli_id`, d.`weekday`, d.`open_at`, d.`close_at`, LOWER(HEX(RANDOM_BYTES(10))) AS `rnd`
  FROM `tbl_clinics` c
  CROSS JOIN (
    SELECT 1 AS `weekday`, '08:00:00' AS `open_at`, '18:00:00' AS `close_at`
    UNION ALL SELECT 2, '08:00:00', '18:00:00'
    UNION ALL SELECT 3, '08:00:00', '18:00:00'
    UNION ALL SELECT 4, '08:00:00', '18:00:00'
    UNION ALL SELECT 5, '08:00:00', '18:00:00'
    UNION ALL SELECT 6, '08:00:00', '12:00:00'
  ) d
  WHERE c.`cli_id` <> '00000000-0000-7000-8000-0000000000f0'
) x;
