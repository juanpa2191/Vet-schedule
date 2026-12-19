-- 0019_seed_consultations_permissions.sql
-- Qué hace:   siembra los permisos de la consulta (rango 230 de DEC-043), en la página Mascotas (210),
--             donde vive la historia. Matriz de ADR-0005: Administrador y Veterinario, todos;
--             Auxiliar, solo ver.
-- Depende de: 0017_seed_clinical_records_permissions.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (230, 210, 'clinical.consultations.view', 'Ver consultas'),
  (231, 210, 'clinical.consultations.create', 'Crear consultas'),
  (232, 210, 'clinical.consultations.edit', 'Editar consultas abiertas'),
  (233, 210, 'clinical.consultations.close', 'Cerrar consultas'),
  (234, 210, 'clinical.consultations.correct', 'Corregir consultas cerradas');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM (SELECT '00000000-0000-7000-8000-000000000001' AS `pro_id` UNION ALL SELECT '00000000-0000-7000-8000-000000000002') p
CROSS JOIN (SELECT 230 AS `per_id` UNION ALL SELECT 231 UNION ALL SELECT 232 UNION ALL SELECT 233 UNION ALL SELECT 234) x;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000003', 230);
