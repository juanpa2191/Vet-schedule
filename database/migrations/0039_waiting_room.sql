-- 0039_waiting_room.sql
-- Qué hace:   sala de espera (ADR-0022):
--             1. En tbl_appointments: apt_arrived_at (hora de llegada), apt_walk_in (llegó sin cita) y
--                apt_urgent (urgente en la sala), los dos últimos 0 o 1.
--             2. Estado ARRIVED ("En sala") en ck_appointments_state; una cita en sala tiene hora de
--                llegada (ck_appointments_arrived). La hora de llegada queda en la cita atendida o
--                cancelada desde la sala, como evidencia; solo se borra al deshacer la llegada.
--             3. Acciones CHECK_IN, UNDO_CHECK_IN y URGENT en ck_appointment_history_action; aph_action
--                pasa de varchar(12) a varchar(15) porque UNDO_CHECK_IN tiene 13 caracteres.
--             4. Índice (cli_id, apt_state, apt_start) para la sala del día.
-- Depende de: 0023_appointments.sql, 0031_schedules.sql, 0036_dewormings.sql.
-- Asume:      los CHECK existen con los valores de 0023; ninguna cita tiene todavía el estado ARRIVED.

ALTER TABLE `tbl_appointments`
  ADD COLUMN `apt_arrived_at` timestamp NULL DEFAULT NULL AFTER `apt_outside_hours`,
  ADD COLUMN `apt_walk_in` tinyint(1) NOT NULL DEFAULT 0 AFTER `apt_arrived_at`,
  ADD COLUMN `apt_urgent` tinyint(1) NOT NULL DEFAULT 0 AFTER `apt_walk_in`,
  ADD INDEX `idx_appointments_clinic_state_start` (`cli_id`, `apt_state`, `apt_start`),
  DROP CHECK `ck_appointments_state`;

ALTER TABLE `tbl_appointments`
  ADD CONSTRAINT `ck_appointments_state` CHECK (`apt_state` IN ('SCHEDULED', 'CONFIRMED', 'ARRIVED', 'ATTENDED', 'NO_SHOW', 'CANCELLED')),
  ADD CONSTRAINT `ck_appointments_arrived` CHECK (`apt_state` <> 'ARRIVED' OR `apt_arrived_at` IS NOT NULL),
  ADD CONSTRAINT `ck_appointments_walk_in` CHECK (`apt_walk_in` IN (0, 1)),
  ADD CONSTRAINT `ck_appointments_urgent` CHECK (`apt_urgent` IN (0, 1));

ALTER TABLE `tbl_appointment_history`
  DROP CHECK `ck_appointment_history_action`;

ALTER TABLE `tbl_appointment_history`
  MODIFY COLUMN `aph_action` varchar(15) NOT NULL,
  ADD CONSTRAINT `ck_appointment_history_action` CHECK (`aph_action` IN (
    'CREATE', 'EDIT', 'RESCHEDULE', 'CONFIRM', 'ATTEND', 'NO_SHOW', 'CANCEL', 'CHECK_IN', 'UNDO_CHECK_IN', 'URGENT'
  ));
