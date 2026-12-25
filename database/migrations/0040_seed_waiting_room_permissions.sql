-- 0040_seed_waiting_room_permissions.sql
-- Qué hace:   siembra la página Sala de espera (309, rango 300 de DEC-043) en el grupo Pacientes, junto a la
--             Agenda, visible con el permiso de ver la agenda (300), y el permiso de registrar llegadas
--             (308: llegó, deshacer, llegó sin cita y urgente) en la Agenda, que ADR-0022 ("Autorización")
--             da a los tres perfiles base de cada clínica cliente: Administrador, Veterinario y Auxiliar.
-- Depende de: 0024_seed_appointments_permissions.sql, 0026_seed_platform.sql, 0039_waiting_room.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (309, 200, 'Sala de espera', '/clinical/waitingRoom', 'EventSeat', 0, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (308, 300, 'clinical.appointments.checkIn', 'Registrar llegadas a la sala de espera');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (309, 300);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, 308
FROM `tbl_profiles` p
WHERE p.`pro_base_key` IN ('ADMIN', 'VET', 'AUX');
