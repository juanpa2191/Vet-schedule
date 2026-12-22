-- 0026_seed_platform.sql
-- Qué hace:   siembra el área platform (ADR-0015, decisión 4): el grupo de menú "Plataforma" (rango 900),
--             la página Clínicas, sus permisos 900–903 y el perfil "Administrador de plataforma"
--             (id fijo 00000000-0000-7000-8000-0000000000f1, clínica Plataforma). Ese perfil administra
--             clínicas, sus propios usuarios y perfiles, y las especies y razas comunes (decisión 6).
--             Quita a los perfiles de las clínicas los permisos de gestionar especies y razas (111–114,
--             121–124): desde ahora solo las consultan.
-- Depende de: 0025_multi_clinic.sql, 0012_seed_catalog_permissions.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (900, NULL, 'Plataforma', NULL, NULL, 95, 'group');

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (901, 900, 'Clínicas', '/platform/clinics', 'Domain', 1, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (900, 901, 'platform.clinics.view', 'Ver las clínicas de la plataforma'),
  (901, 901, 'platform.clinics.create', 'Crear clínicas'),
  (902, 901, 'platform.clinics.edit', 'Editar clínicas'),
  (903, 901, 'platform.clinics.suspend', 'Suspender o reactivar clínicas');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (901, 900);

INSERT INTO `tbl_profiles` (`pro_id`, `cli_id`, `pro_name`, `pro_description`, `pro_base_key`, `sta_id`) VALUES
  ('00000000-0000-7000-8000-0000000000f1', '00000000-0000-7000-8000-0000000000f0', 'Administrador de plataforma', 'Crea y administra las clínicas de la plataforma', 'PLATFORM', 1);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT '00000000-0000-7000-8000-0000000000f1', `per_id`
FROM `tbl_permissions`
WHERE `per_id` = 1 OR `per_id` BETWEEN 10 AND 25 OR `per_id` BETWEEN 110 AND 124 OR `per_id` BETWEEN 900 AND 903;

DELETE pp FROM `tbl_profile_permissions` pp
JOIN `tbl_profiles` p ON p.`pro_id` = pp.`pro_id`
WHERE p.`cli_id` <> '00000000-0000-7000-8000-0000000000f0'
  AND pp.`per_id` IN (111, 112, 113, 114, 121, 122, 123, 124);

DELETE up FROM `tbl_user_permissions` up
JOIN `tbl_users` u ON u.`use_id` = up.`use_id`
WHERE u.`cli_id` <> '00000000-0000-7000-8000-0000000000f0'
  AND up.`usp_granted` = 1
  AND up.`per_id` IN (111, 112, 113, 114, 121, 122, 123, 124);
