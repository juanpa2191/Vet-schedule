-- 0028_seed_inventory_permissions.sql
-- Qué hace:   siembra el área inventory (ADR-0016): el grupo de menú "Inventario" (rango 400 de DEC-043),
--             las páginas Productos, Entradas y Movimientos, sus permisos 400–414 y la matriz aprobada en
--             todas las clínicas cliente, por perfil base: Administrador, todos; Veterinario, ver y
--             registrar salidas; Auxiliar, ver, registrar entradas y registrar salidas.
-- Depende de: 0025_multi_clinic.sql (pro_base_key), 0027_inventory.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (400, NULL, 'Inventario', NULL, NULL, 30, 'group');

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (401, 400, 'Productos', '/inventory/products', 'Inventory2', 1, 'item'),
  (410, 400, 'Entradas', '/inventory/entries', 'LocalShipping', 2, 'item'),
  (411, 400, 'Movimientos', '/inventory/movements', 'SwapVert', 3, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (400, 401, 'inventory.products.view', 'Ver productos, lotes y stock'),
  (401, 401, 'inventory.products.create', 'Crear productos'),
  (402, 401, 'inventory.products.edit', 'Editar productos'),
  (403, 401, 'inventory.products.changeStatus', 'Activar o desactivar productos'),
  (410, 411, 'inventory.movements.view', 'Ver entradas y movimientos del inventario'),
  (411, 410, 'inventory.entries.create', 'Registrar entradas de compra'),
  (412, 410, 'inventory.entries.void', 'Anular entradas de compra'),
  (413, 401, 'inventory.exits.create', 'Registrar salidas: uso en paciente, consumo y entrega'),
  (414, 401, 'inventory.adjustments.create', 'Registrar ajustes por conteo y bajas');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (401, 400),
  (410, 410),
  (411, 410);

-- Matriz de ADR-0016 ("Autorización") en los perfiles base de cada clínica cliente.
INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` BETWEEN 400 AND 414;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'VET' AND x.`per_id` IN (400, 410, 413);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` IN (400, 410, 411, 413);
