-- 0032_seed_schedules_permissions.sql
-- Qué hace:   siembra la página Horarios (rango 320 de DEC-043) en el grupo Pacientes, sus permisos y el de
--             agendar fuera de horario (307, en la Agenda), con la matriz de ADR-0019 ("Autorización") en
--             los perfiles base de cada clínica cliente: Administrador, todos; Veterinario, ver, su propio
--             horario y agendar fuera de horario; Auxiliar, ver.
-- Depende de: 0024_seed_appointments_permissions.sql, 0026_seed_platform.sql, 0031_schedules.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (320, 200, 'Horarios', '/clinical/schedules', 'Schedule', 3, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (307, 300, 'clinical.appointments.outsideHours', 'Agendar fuera de horario (urgencia)'),
  (320, 320, 'clinical.schedules.view', 'Ver horarios, cierres y ausencias'),
  (321, 320, 'clinical.schedules.editClinic', 'Editar el horario y los cierres de la clínica'),
  (322, 320, 'clinical.schedules.editVet', 'Editar el horario y las ausencias de cualquier veterinario'),
  (323, 320, 'clinical.schedules.editOwn', 'Editar su propio horario y sus ausencias');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (320, 320);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` IN (307, 320, 321, 322, 323);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'VET' AND x.`per_id` IN (307, 320, 323);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` = 320;
