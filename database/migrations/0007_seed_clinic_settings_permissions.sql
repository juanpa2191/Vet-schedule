-- 0007_seed_clinic_settings_permissions.sql
-- Qué hace:   siembra el grupo "Administración", la página "Datos de la clínica" y sus permisos
--             (rango 100-109, DEC-043), y se los otorga al perfil Administrador.
-- Depende de: 0002_seed_pages_permissions.sql, 0003_seed_admin_profile.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (100, NULL, 'Administración', NULL, NULL, 80, 'group'),
  (101, 100, 'Datos de la clínica', '/admin/clinicSettings', 'Store', 1, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (100, 101, 'admin.clinicSettings.view', 'Ver los datos de la clínica'),
  (101, 101, 'admin.clinicSettings.edit', 'Editar los datos de la clínica');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (101, 100);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000001', 100),
  ('00000000-0000-7000-8000-000000000001', 101);
