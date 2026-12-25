-- 0038_seed_vaccination_card_permission.sql
-- Qué hace:   siembra el permiso de imprimir el carnet de vacunas y desparasitación en PDF (245, rango
--             240 de DEC-043) en la página Mascotas (210), con los de la vacunación, y lo otorga a los
--             tres perfiles base de cada clínica cliente (Administrador, Veterinario y Auxiliar), como
--             dice la propuesta del carnet (engineering/adr/0011-vaccinations/2026-12-25-carnet-pdf/).
-- Depende de: 0022_seed_vaccinations_prescriptions_permissions.sql, 0026_seed_platform.sql.
-- Asume:      id libre. Coincide con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (245, 210, 'clinical.vaccinations.printCard', 'Imprimir el carnet de vacunas');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, 245
FROM `tbl_profiles` p
WHERE p.`pro_base_key` IN ('ADMIN', 'VET', 'AUX');
