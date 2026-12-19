-- 0001_seed_status.sql
-- Qué hace:   siembra los estados de visibilidad ACTIVE / INACTIVE / DELETED (DEC-025).
-- Depende de: bdtemplate.sql.
-- Asume:      tbl_status vacía. Los ids coinciden con server/src/common/constants/status.constants.js;
--             el servidor verifica el catálogo al arrancar y no arranca si difieren.

INSERT INTO `tbl_status` (`sta_id`, `sta_key`, `sta_name`) VALUES
  (1, 'ACTIVE', 'Activo'),
  (2, 'INACTIVE', 'Inactivo'),
  (3, 'DELETED', 'Eliminado');
