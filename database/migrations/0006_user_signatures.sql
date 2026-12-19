-- 0006_user_signatures.sql
-- Qué hace:   crea tbl_user_signatures: la firma del usuario (veterinario) para la fórmula médica,
--             una por usuario, PNG o JPEG de hasta 200 KB (ADR-0005, decisión 5). Aparte de tbl_users
--             para que los listados de usuarios no carguen la imagen.
-- Depende de: bdtemplate.sql (tbl_users).
-- Asume:      tabla nueva. La firma se reemplaza, no se elimina: lleva solo las columnas de creación y
--             actualización; cada cambio queda en la bitácora.

CREATE TABLE `tbl_user_signatures` (
  `usg_id` char(36) NOT NULL,
  `use_id` char(36) NOT NULL,
  `usg_image` mediumblob NOT NULL,
  `usg_mime` varchar(20) NOT NULL,
  `usg_size` int NOT NULL,
  `usg_create_by` char(36) DEFAULT NULL,
  `usg_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `usg_update_by` char(36) DEFAULT NULL,
  `usg_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`usg_id`),
  UNIQUE INDEX `uq_user_signatures_user` (`use_id`),
  CONSTRAINT `ck_user_signatures_mime` CHECK (`usg_mime` IN ('image/png', 'image/jpeg')),
  CONSTRAINT `ck_user_signatures_size` CHECK (`usg_size` > 0 AND `usg_size` <= 204800),
  CONSTRAINT `tbl_user_signatures_use_id` FOREIGN KEY (`use_id`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_user_signatures_create_by` FOREIGN KEY (`usg_create_by`) REFERENCES `tbl_users` (`use_id`),
  CONSTRAINT `tbl_user_signatures_update_by` FOREIGN KEY (`usg_update_by`) REFERENCES `tbl_users` (`use_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
