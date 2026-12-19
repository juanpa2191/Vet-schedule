-- 0011_seed_vaccines.sql
-- Qué hace:   siembra una lista inicial de vacunas para la clínica única (ADR-0006, decisión 2), con
--             ids fijos (prefijo 8003). Los días de refuerzo solo sugieren la próxima dosis (ADR-0011).
-- Depende de: 0004_clinics.sql, 0010_seed_species_breeds.sql.
-- Asume:      tabla vacía. La clínica ajusta nombres, especies y refuerzos desde Administración > Vacunas.

INSERT INTO `tbl_vaccines` (`vcn_id`, `cli_id`, `vcn_name`, `spe_id`, `vcn_booster_days`, `sta_id`) VALUES
  ('00000000-0000-7000-8003-000000000001', '00000000-0000-7000-8000-0000000000c1', 'Rabia', NULL, 365, 1),
  ('00000000-0000-7000-8003-000000000002', '00000000-0000-7000-8000-0000000000c1', 'Múltiple canina (moquillo, hepatitis, parvovirus, parainfluenza, leptospira)', '00000000-0000-7000-8001-000000000001', 365, 1),
  ('00000000-0000-7000-8003-000000000003', '00000000-0000-7000-8000-0000000000c1', 'Tos de las perreras (Bordetella)', '00000000-0000-7000-8001-000000000001', 365, 1),
  ('00000000-0000-7000-8003-000000000004', '00000000-0000-7000-8000-0000000000c1', 'Triple felina (rinotraqueítis, calicivirus, panleucopenia)', '00000000-0000-7000-8001-000000000002', 365, 1),
  ('00000000-0000-7000-8003-000000000005', '00000000-0000-7000-8000-0000000000c1', 'Leucemia felina', '00000000-0000-7000-8001-000000000002', 365, 1);
