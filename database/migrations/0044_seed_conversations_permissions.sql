-- 0044_seed_conversations_permissions.sql
-- Qué hace:   siembra la página WhatsApp (330, rango 330 de DEC-043) en el grupo Pacientes, junto a la Agenda y
--             la Sala de espera, visible con el permiso de ver la bandeja (330), y los permisos de la bandeja
--             con la matriz de ADR-0023 ("Autorización") en los perfiles base de cada clínica cliente:
--             Administrador, los cuatro; Veterinario y Auxiliar, ver, contestar y gestionar (330 a 332).
-- Depende de: 0024_seed_appointments_permissions.sql, 0026_seed_platform.sql, 0043_whatsapp_conversations.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (330, 200, 'WhatsApp', '/clinical/conversations', 'WhatsApp', 0, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (330, 330, 'clinical.conversations.view', 'Ver la bandeja de WhatsApp'),
  (331, 330, 'clinical.conversations.reply', 'Contestar por WhatsApp'),
  (332, 330, 'clinical.conversations.manage', 'Asignar, cerrar y ligar conversaciones'),
  (333, 330, 'clinical.conversations.settings', 'Conectar el número de WhatsApp');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (330, 330);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` BETWEEN 330 AND 333;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` IN ('VET', 'AUX') AND x.`per_id` BETWEEN 330 AND 332;
