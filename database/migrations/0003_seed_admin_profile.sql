-- 0003_seed_admin_profile.sql
-- Qué hace:   crea el perfil Administrador (pro_id fijo 00000000-0000-7000-8000-000000000001, ADR-0014) con todos los permisos existentes.
-- Depende de: 0001_seed_status.sql, 0002_seed_pages_permissions.sql.
-- Asume:      tbl_profiles vacía. No hay superusuario en código (ADR-0003, decisión 8): el
--             administrador es este perfil. Todo permiso nuevo se le otorga también en
--             server/prisma/seed.js. El primer usuario lo crea el seed con SEED_ADMIN_* del .env.

INSERT INTO `tbl_profiles` (`pro_id`, `pro_name`, `pro_description`, `sta_id`) VALUES
  ('00000000-0000-7000-8000-000000000001', 'Administrador', 'Acceso total al sistema', 1);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT '00000000-0000-7000-8000-000000000001', `per_id` FROM `tbl_permissions`;
