-- 0030_seed_billing.sql
-- Qué hace:   siembra la caja y la facturación (ADR-0017):
--             1. Municipios con código DANE: las capitales de departamento y el área metropolitana de
--                Medellín (semilla parcial, ids fijos con prefijo 8004). La plataforma agrega el resto
--                desde Administración > Municipios.
--             2. El grupo de menú "Caja" (rango 500 de DEC-043) con Caja, Ventas y Facturación, y las
--                páginas Servicios y Municipios en Administración.
--             3. Los permisos 500–541 y la matriz aprobada en los perfiles base de cada clínica cliente:
--                Administrador, todos menos los de municipios que solo tiene la plataforma; Veterinario,
--                ver servicios y municipios, ver ventas y armar cuentas; Auxiliar, además cobrar, operar
--                su turno y reenviar documentos. La plataforma gestiona los municipios.
-- Depende de: 0026_seed_platform.sql (perfil de la plataforma), 0029_billing.sql.
-- Asume:      ids libres. Coinciden con permissions.constants.js, platform.constants.js y server/prisma/seed.js.

INSERT INTO `tbl_municipalities` (`mun_id`, `mun_code`, `mun_name`, `mun_department`, `sta_id`) VALUES
  ('00000000-0000-7000-8004-000000000001', '05001', 'Medellín', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000002', '05088', 'Bello', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000003', '05266', 'Envigado', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000004', '05360', 'Itagüí', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000005', '05631', 'Sabaneta', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000006', '05615', 'Rionegro', 'Antioquia', 1),
  ('00000000-0000-7000-8004-000000000007', '08001', 'Barranquilla', 'Atlántico', 1),
  ('00000000-0000-7000-8004-000000000008', '11001', 'Bogotá, D.C.', 'Bogotá, D.C.', 1),
  ('00000000-0000-7000-8004-000000000009', '13001', 'Cartagena de Indias', 'Bolívar', 1),
  ('00000000-0000-7000-8004-000000000010', '15001', 'Tunja', 'Boyacá', 1),
  ('00000000-0000-7000-8004-000000000011', '17001', 'Manizales', 'Caldas', 1),
  ('00000000-0000-7000-8004-000000000012', '18001', 'Florencia', 'Caquetá', 1),
  ('00000000-0000-7000-8004-000000000013', '19001', 'Popayán', 'Cauca', 1),
  ('00000000-0000-7000-8004-000000000014', '20001', 'Valledupar', 'Cesar', 1),
  ('00000000-0000-7000-8004-000000000015', '23001', 'Montería', 'Córdoba', 1),
  ('00000000-0000-7000-8004-000000000016', '27001', 'Quibdó', 'Chocó', 1),
  ('00000000-0000-7000-8004-000000000017', '41001', 'Neiva', 'Huila', 1),
  ('00000000-0000-7000-8004-000000000018', '44001', 'Riohacha', 'La Guajira', 1),
  ('00000000-0000-7000-8004-000000000019', '47001', 'Santa Marta', 'Magdalena', 1),
  ('00000000-0000-7000-8004-000000000020', '50001', 'Villavicencio', 'Meta', 1),
  ('00000000-0000-7000-8004-000000000021', '52001', 'Pasto', 'Nariño', 1),
  ('00000000-0000-7000-8004-000000000022', '54001', 'Cúcuta', 'Norte de Santander', 1),
  ('00000000-0000-7000-8004-000000000023', '63001', 'Armenia', 'Quindío', 1),
  ('00000000-0000-7000-8004-000000000024', '66001', 'Pereira', 'Risaralda', 1),
  ('00000000-0000-7000-8004-000000000025', '68001', 'Bucaramanga', 'Santander', 1),
  ('00000000-0000-7000-8004-000000000026', '70001', 'Sincelejo', 'Sucre', 1),
  ('00000000-0000-7000-8004-000000000027', '73001', 'Ibagué', 'Tolima', 1),
  ('00000000-0000-7000-8004-000000000028', '76001', 'Cali', 'Valle del Cauca', 1),
  ('00000000-0000-7000-8004-000000000029', '81001', 'Arauca', 'Arauca', 1),
  ('00000000-0000-7000-8004-000000000030', '85001', 'Yopal', 'Casanare', 1),
  ('00000000-0000-7000-8004-000000000031', '86001', 'Mocoa', 'Putumayo', 1),
  ('00000000-0000-7000-8004-000000000032', '88001', 'San Andrés', 'Archipiélago de San Andrés', 1),
  ('00000000-0000-7000-8004-000000000033', '91001', 'Leticia', 'Amazonas', 1),
  ('00000000-0000-7000-8004-000000000034', '94001', 'Inírida', 'Guainía', 1),
  ('00000000-0000-7000-8004-000000000035', '95001', 'San José del Guaviare', 'Guaviare', 1),
  ('00000000-0000-7000-8004-000000000036', '97001', 'Mitú', 'Vaupés', 1),
  ('00000000-0000-7000-8004-000000000037', '99001', 'Puerto Carreño', 'Vichada', 1);

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (500, NULL, 'Caja', NULL, NULL, 35, 'group');

INSERT INTO `tbl_pages` (`pag_id`, `pag_parent`, `pag_name`, `pag_url`, `pag_icon`, `pag_order`, `pag_type`) VALUES
  (501, 500, 'Caja', '/billing/cashSessions', 'PointOfSale', 1, 'item'),
  (510, 500, 'Ventas', '/billing/sales', 'ReceiptLong', 2, 'item'),
  (540, 500, 'Facturación', '/billing/billingSettings', 'RequestQuote', 3, 'item'),
  (502, 100, 'Servicios', '/admin/services', 'MedicalServices', 5, 'item'),
  (506, 100, 'Municipios', '/admin/municipalities', 'Place', 6, 'item');

INSERT INTO `tbl_permissions` (`per_id`, `pag_id`, `per_key`, `per_name`) VALUES
  (500, 502, 'admin.services.view', 'Ver servicios cobrables'),
  (501, 502, 'admin.services.create', 'Crear servicios cobrables'),
  (502, 502, 'admin.services.edit', 'Editar servicios cobrables'),
  (503, 502, 'admin.services.delete', 'Eliminar servicios cobrables'),
  (504, 502, 'admin.services.changeStatus', 'Activar o desactivar servicios cobrables'),
  (505, 506, 'admin.municipalities.view', 'Ver municipios'),
  (506, 506, 'admin.municipalities.create', 'Crear municipios'),
  (507, 506, 'admin.municipalities.edit', 'Editar municipios'),
  (508, 506, 'admin.municipalities.delete', 'Eliminar municipios'),
  (509, 506, 'admin.municipalities.changeStatus', 'Activar o desactivar municipios'),
  (510, 510, 'billing.sales.view', 'Ver ventas, recibos, facturas y su estado'),
  (511, 510, 'billing.sales.create', 'Armar y editar ventas abiertas'),
  (512, 510, 'billing.sales.confirm', 'Cobrar ventas'),
  (513, 510, 'billing.sales.discount', 'Aplicar descuentos'),
  (514, 510, 'billing.creditNotes.create', 'Registrar notas crédito y reembolsos'),
  (520, 501, 'billing.cash.operate', 'Abrir, mover y cerrar el propio turno de caja'),
  (521, 501, 'billing.cash.manage', 'Ver todos los turnos y cerrar el de otra persona'),
  (530, 510, 'billing.documents.resend', 'Reenviar documentos electrónicos'),
  (540, 540, 'billing.settings.view', 'Ver la configuración de facturación'),
  (541, 540, 'billing.settings.edit', 'Editar datos fiscales, numeración y proveedor');

INSERT INTO `tbl_page_permissions` (`pag_id`, `per_id`) VALUES
  (501, 520),
  (501, 521),
  (510, 510),
  (540, 540),
  (502, 500),
  (506, 505);

-- Matriz de ADR-0017 ("Autorización") en los perfiles base de cada clínica cliente.
INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'ADMIN' AND x.`per_id` BETWEEN 500 AND 541 AND x.`per_id` NOT IN (506, 507, 508, 509);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'VET' AND x.`per_id` IN (500, 505, 510, 511);

INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'AUX' AND x.`per_id` IN (500, 505, 510, 511, 512, 520, 530);

-- La plataforma gestiona el catálogo común de municipios, como especies y razas (ADR-0015).
INSERT INTO `tbl_profile_permissions` (`pro_id`, `per_id`)
SELECT p.`pro_id`, x.`per_id`
FROM `tbl_profiles` p
CROSS JOIN `tbl_permissions` x
WHERE p.`pro_base_key` = 'PLATFORM' AND x.`per_id` BETWEEN 505 AND 509;
