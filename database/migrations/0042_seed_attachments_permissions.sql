-- 0042_seed_attachments_permissions.sql
-- Qué hace:   siembra los permisos de los adjuntos (rango 270 de DEC-043) en la página Mascotas (210),
--             con la matriz de ADR-0020 ("Autorización") en los perfiles base de cada clínica cliente:
--             Administrador y Veterinario, los tres; Auxiliar, ver y subir. Cambiar la foto de la
--             mascota usa clinical.pets.edit (212), que ya existe.
-- Depende de: 0015_seed_owners_pets_permissions.sql, 0026_seed_platform.sql, 0041_attachments.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (270, 210, 'clinical.attachments.view', 'Ver y descargar adjuntos'),
  (271, 210, 'clinical.attachments.upload', 'Subir adjuntos'),
  (272, 210, 'clinical.attachments.void', 'Anular adjuntos');

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` IN ('ADMIN', 'VET') AND x.`per_id` BETWEEN 270 AND 272;

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` IN (270, 271);
