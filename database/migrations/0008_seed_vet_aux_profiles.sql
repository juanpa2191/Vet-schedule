-- 0008_seed_vet_aux_profiles.sql
-- Qué hace:   siembra los perfiles Veterinario y Auxiliar (ADR-0005, decisión 3) con ids fijos y sus
--             permisos por defecto de hoy: ver el inicio y los datos de la clínica. Cada fase del plan
--             les suma los permisos de su módulo según la matriz de ADR-0005.
-- Depende de: 0007_seed_clinic_settings_permissions.sql.
-- Asume:      perfiles nuevos. Coinciden con SEED_PROFILES de server/prisma/seed.js.

INSERT INTO `tbl_profiles` (`pro_id`, `pro_name`, `pro_description`, `sta_id`) VALUES
  ('00000000-0000-7000-8000-000000000002', 'Veterinario', 'Atiende pacientes y firma los registros clínicos', 1),
  ('00000000-0000-7000-8000-000000000003', 'Auxiliar', 'Recepción, agenda y apoyo en la atención', 1);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000002', 1),
  ('00000000-0000-7000-8000-000000000002', 100),
  ('00000000-0000-7000-8000-000000000003', 1),
  ('00000000-0000-7000-8000-000000000003', 100);
