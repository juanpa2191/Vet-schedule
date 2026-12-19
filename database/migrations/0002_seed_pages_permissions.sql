-- 0002_seed_pages_permissions.sql
-- Qué hace:   siembra las páginas base del menú, los permisos base y qué permiso hace visible cada página.
-- Depende de: bdtemplate.sql.
-- Asume:      tablas vacías. Los per_id coinciden con server/src/common/constants/permissions.constants.js.
--             Los ids no se renumeran ni se reutilizan (ADR-0003, decisión 9). Rangos libres por área:
--             1-9 app, 10-49 security; los módulos del dominio empiezan en 100.

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (1, NULL, 'General', NULL, NULL, 1, 'group'),
  (2, 1, 'Inicio', '/dashboard', 'Home', 1, 'item'),
  (10, NULL, 'Seguridad', NULL, NULL, 90, 'group'),
  (11, 10, 'Usuarios', '/security/users', 'People', 1, 'item'),
  (12, 10, 'Perfiles', '/security/profiles', 'Badge', 2, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (1, 2, 'app.dashboard.view', 'Ver inicio'),
  (10, 11, 'security.users.view', 'Ver usuarios'),
  (11, 11, 'security.users.create', 'Crear usuarios'),
  (12, 11, 'security.users.edit', 'Editar usuarios'),
  (13, 11, 'security.users.delete', 'Eliminar usuarios'),
  (14, 11, 'security.users.changeStatus', 'Activar o desactivar usuarios'),
  (15, 11, 'security.users.assign', 'Asignar permisos a usuarios'),
  (20, 12, 'security.profiles.view', 'Ver perfiles'),
  (21, 12, 'security.profiles.create', 'Crear perfiles'),
  (22, 12, 'security.profiles.edit', 'Editar perfiles'),
  (23, 12, 'security.profiles.delete', 'Eliminar perfiles'),
  (24, 12, 'security.profiles.changeStatus', 'Activar o desactivar perfiles'),
  (25, 12, 'security.profiles.assign', 'Asignar permisos a perfiles');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (2, 1),
  (11, 10),
  (12, 20);
