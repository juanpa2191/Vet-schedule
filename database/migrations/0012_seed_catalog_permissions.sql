-- 0012_seed_catalog_permissions.sql
-- Qué hace:   siembra las páginas Especies, Razas y Vacunas (grupo Administración) y sus cinco permisos
--             cada una (DEC-020; rangos 110, 120 y 130 de DEC-043). Gestionar: Administrador. Ver:
--             también Veterinario y Auxiliar (matriz de ADR-0005).
-- Depende de: 0007_seed_clinic_settings_permissions.sql, 0008_seed_vet_aux_profiles.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (102, 100, 'Especies', '/admin/species', 'Pets', 2, 'item'),
  (103, 100, 'Razas', '/admin/breeds', 'Category', 3, 'item'),
  (104, 100, 'Vacunas', '/admin/vaccines', 'Vaccines', 4, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (110, 102, 'admin.species.view', 'Ver especies'),
  (111, 102, 'admin.species.create', 'Crear especies'),
  (112, 102, 'admin.species.edit', 'Editar especies'),
  (113, 102, 'admin.species.delete', 'Eliminar especies'),
  (114, 102, 'admin.species.changeStatus', 'Activar o desactivar especies'),
  (120, 103, 'admin.breeds.view', 'Ver razas'),
  (121, 103, 'admin.breeds.create', 'Crear razas'),
  (122, 103, 'admin.breeds.edit', 'Editar razas'),
  (123, 103, 'admin.breeds.delete', 'Eliminar razas'),
  (124, 103, 'admin.breeds.changeStatus', 'Activar o desactivar razas'),
  (130, 104, 'admin.vaccines.view', 'Ver vacunas'),
  (131, 104, 'admin.vaccines.create', 'Crear vacunas'),
  (132, 104, 'admin.vaccines.edit', 'Editar vacunas'),
  (133, 104, 'admin.vaccines.delete', 'Eliminar vacunas'),
  (134, 104, 'admin.vaccines.changeStatus', 'Activar o desactivar vacunas');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (102, 110),
  (103, 120),
  (104, 130);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT '00000000-0000-7000-8000-000000000001', `per_id` FROM `tbl_permissions` WHERE `per_id` BETWEEN 110 AND 134;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000002', 110),
  ('00000000-0000-7000-8000-000000000002', 120),
  ('00000000-0000-7000-8000-000000000002', 130),
  ('00000000-0000-7000-8000-000000000003', 110),
  ('00000000-0000-7000-8000-000000000003', 120),
  ('00000000-0000-7000-8000-000000000003', 130);
