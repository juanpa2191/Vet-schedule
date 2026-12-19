-- 0015_seed_owners_pets_permissions.sql
-- Qué hace:   siembra el grupo "Pacientes" con Propietarios y Mascotas, sus permisos (rangos 200 y 210
--             de DEC-043) y la matriz de ADR-0005: Administrador todo; Veterinario y Auxiliar ver,
--             crear, editar y registrar consentimientos; el fallecimiento, Administrador y Veterinario.
-- Depende de: 0008_seed_vet_aux_profiles.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (200, NULL, 'Pacientes', NULL, NULL, 20, 'group'),
  (201, 200, 'Propietarios', '/clinical/owners', 'People', 1, 'item'),
  (210, 200, 'Mascotas', '/clinical/pets', 'Pets', 2, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (200, 201, 'clinical.owners.view', 'Ver propietarios'),
  (201, 201, 'clinical.owners.create', 'Crear propietarios'),
  (202, 201, 'clinical.owners.edit', 'Editar propietarios'),
  (203, 201, 'clinical.owners.delete', 'Eliminar propietarios'),
  (204, 201, 'clinical.owners.changeStatus', 'Activar o desactivar propietarios'),
  (205, 201, 'clinical.owners.consent', 'Registrar o revocar el consentimiento de datos'),
  (210, 210, 'clinical.pets.view', 'Ver mascotas'),
  (211, 210, 'clinical.pets.create', 'Crear mascotas'),
  (212, 210, 'clinical.pets.edit', 'Editar mascotas'),
  (213, 210, 'clinical.pets.delete', 'Eliminar mascotas'),
  (214, 210, 'clinical.pets.changeStatus', 'Activar o desactivar mascotas'),
  (215, 210, 'clinical.pets.deceased', 'Registrar el fallecimiento');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (201, 200),
  (210, 210);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT '00000000-0000-7000-8000-000000000001', `per_id` FROM `tbl_permissions` WHERE `per_id` BETWEEN 200 AND 215;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM (SELECT '00000000-0000-7000-8000-000000000002' AS `pro_id` UNION ALL SELECT '00000000-0000-7000-8000-000000000003') p
CROSS JOIN (SELECT 200 AS `per_id` UNION ALL SELECT 201 UNION ALL SELECT 202 UNION ALL SELECT 205
            UNION ALL SELECT 210 UNION ALL SELECT 211 UNION ALL SELECT 212) x;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`) VALUES
  ('00000000-0000-7000-8000-000000000002', 215);
