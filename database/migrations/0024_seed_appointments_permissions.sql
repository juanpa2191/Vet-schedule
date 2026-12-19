-- 0024_seed_appointments_permissions.sql
-- Qué hace:   siembra la página Agenda (rango 300 de DEC-043) en el grupo Pacientes, sus permisos y la
--             matriz de ADR-0005: Administrador y Veterinario, todos; Auxiliar, todos menos atender
--             (atender crea el registro clínico, que firma el veterinario).
-- Depende de: 0015_seed_owners_pets_permissions.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (300, 200, 'Agenda', '/clinical/appointments', 'CalendarMonth', 0, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (300, 300, 'clinical.appointments.view', 'Ver la agenda'),
  (301, 300, 'clinical.appointments.create', 'Agendar citas'),
  (302, 300, 'clinical.appointments.edit', 'Editar y reprogramar citas'),
  (303, 300, 'clinical.appointments.confirm', 'Confirmar citas'),
  (304, 300, 'clinical.appointments.attend', 'Atender citas'),
  (305, 300, 'clinical.appointments.noShow', 'Marcar inasistencia'),
  (306, 300, 'clinical.appointments.cancel', 'Cancelar citas');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (300, 300);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM (SELECT '00000000-0000-7000-8000-000000000001' AS `pro_id` UNION ALL SELECT '00000000-0000-7000-8000-000000000002') p
CROSS JOIN `tbl_permissions` x
WHERE x.`per_id` BETWEEN 300 AND 306;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT '00000000-0000-7000-8000-000000000003', `per_id` FROM `tbl_permissions` WHERE `per_id` BETWEEN 300 AND 306 AND `per_id` <> 304;
