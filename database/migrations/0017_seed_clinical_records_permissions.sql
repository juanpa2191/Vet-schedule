-- 0017_seed_clinical_records_permissions.sql
-- Qué hace:   siembra los permisos de la base de la historia clínica (rango 220 de DEC-043): ver la
--             historia completa y anular un registro. La historia se ve en la ficha de la mascota,
--             así que los permisos cuelgan de la página Mascotas (210). Matriz de ADR-0005: ver,
--             los tres perfiles; anular, Administrador y Veterinario.
-- Depende de: 0015_seed_owners_pets_permissions.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (220, 210, 'clinical.clinicalRecords.view', 'Ver la historia clínica'),
  (221, 210, 'clinical.clinicalRecords.void', 'Anular un registro clínico');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000001', 220),
  ('00000000-0000-7000-8000-000000000001', 221),
  ('00000000-0000-7000-8000-000000000002', 220),
  ('00000000-0000-7000-8000-000000000002', 221),
  ('00000000-0000-7000-8000-000000000003', 220);
