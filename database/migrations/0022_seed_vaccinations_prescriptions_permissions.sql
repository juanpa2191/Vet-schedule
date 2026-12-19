-- 0022_seed_vaccinations_prescriptions_permissions.sql
-- Qué hace:   siembra los permisos de vacunación (rango 240) y fórmula médica (rango 250) de DEC-043,
--             en la página Mascotas (210). Matriz de ADR-0005: Administrador y Veterinario, todos;
--             Auxiliar, ver y registrar vacunas, y ver e imprimir fórmulas.
-- Depende de: 0019_seed_consultations_permissions.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (240, 210, 'clinical.vaccinations.view', 'Ver vacunaciones'),
  (241, 210, 'clinical.vaccinations.create', 'Registrar vacunaciones'),
  (242, 210, 'clinical.vaccinations.edit', 'Editar vacunaciones abiertas'),
  (243, 210, 'clinical.vaccinations.close', 'Cerrar vacunaciones'),
  (244, 210, 'clinical.vaccinations.correct', 'Corregir vacunaciones cerradas'),
  (250, 210, 'clinical.prescriptions.view', 'Ver fórmulas médicas'),
  (251, 210, 'clinical.prescriptions.create', 'Crear fórmulas médicas'),
  (252, 210, 'clinical.prescriptions.edit', 'Editar fórmulas abiertas'),
  (253, 210, 'clinical.prescriptions.close', 'Cerrar fórmulas médicas'),
  (254, 210, 'clinical.prescriptions.correct', 'Corregir fórmulas cerradas'),
  (255, 210, 'clinical.prescriptions.print', 'Imprimir fórmulas médicas');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM (SELECT '00000000-0000-7000-8000-000000000001' AS `pro_id` UNION ALL SELECT '00000000-0000-7000-8000-000000000002') p
CROSS JOIN `tbl_permissions` x
WHERE x.`per_id` BETWEEN 240 AND 255;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000003', 240),
  ('00000000-0000-7000-8000-000000000003', 241),
  ('00000000-0000-7000-8000-000000000003', 250),
  ('00000000-0000-7000-8000-000000000003', 255);
