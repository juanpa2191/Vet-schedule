-- 0033_seed_inventory_import_permission.sql
-- Qué hace:   siembra el permiso de cargar el inventario inicial desde Excel (415, página Entradas) y lo
--             asigna solo al perfil Administrador de cada clínica cliente (fase 11, bloque C; propuesta
--             aceptada en engineering/adr/0016-inventory/2026-12-24-carga-excel/).
-- Depende de: 0028_seed_inventory_permissions.sql, 0026_seed_platform.sql.
-- Asume:      id libre. Coincide con permissions.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (415, 410, 'inventory.entries.import', 'Cargar el inventario inicial desde Excel');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` = 415;
