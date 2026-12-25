-- 0035_seed_reminders_permissions.sql
-- Qué hace:   siembra la página Recordatorios (rango 310 de DEC-043) en el grupo Pacientes y sus permisos,
--             con la matriz de ADR-0018 ("Autorización") en los perfiles base de cada clínica cliente:
--             Administrador, todos; Veterinario, ver; Auxiliar, ver y reenviar.
-- Depende de: 0024_seed_appointments_permissions.sql, 0026_seed_platform.sql, 0034_reminders.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (310, 200, 'Recordatorios', '/clinical/reminders', 'NotificationsActive', 4, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (310, 310, 'clinical.reminders.view', 'Ver los recordatorios y su estado'),
  (311, 310, 'clinical.reminders.resend', 'Reenviar un recordatorio fallido o no enviar uno pendiente'),
  (312, 310, 'clinical.reminders.settings', 'Configurar los recordatorios, sus credenciales y la prueba de envío');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (310, 310);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` IN (310, 311, 312);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'VET' AND x.`per_id` = 310;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` IN (310, 311);
