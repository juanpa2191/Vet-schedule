-- 0037_seed_dewormings_permissions.sql
-- Qué hace:   siembra los permisos de la desparasitación (rango 260 de DEC-043) en la página Mascotas (210),
--             con la matriz de ADR-0021 ("Autorización") en los perfiles base de cada clínica cliente:
--             Administrador y Veterinario, todos; Auxiliar, ver y registrar.
-- Depende de: 0022_seed_vaccinations_prescriptions_permissions.sql, 0026_seed_platform.sql, 0036_dewormings.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (260, 210, 'clinical.dewormings.view', 'Ver desparasitaciones'),
  (261, 210, 'clinical.dewormings.create', 'Registrar desparasitaciones'),
  (262, 210, 'clinical.dewormings.edit', 'Editar desparasitaciones abiertas'),
  (263, 210, 'clinical.dewormings.close', 'Cerrar desparasitaciones'),
  (264, 210, 'clinical.dewormings.correct', 'Corregir desparasitaciones cerradas');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` IN ('ADMIN', 'VET') AND x.`per_id` BETWEEN 260 AND 264;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` IN (260, 261);
