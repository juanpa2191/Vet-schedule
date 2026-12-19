# Reporte de implementación: alta de clínica, alcance y personal (ADR-0005)

```text
Cambio                2026-12-19-alta (fase 1 del plan v1)
Estado                COMPLETADA
Desglose              las fichas 1.1 a 1.11 de docs/plan-v1.md, implementadas en orden por la misma sesión
```

## Qué quedó

| Ficha | Resultado |
| --- | --- |
| 1.1 | `0004_clinics.sql`: `tbl_clinics` y la clínica única con id fijo `…0000000000c1` |
| 1.2 | `0005_users_clinic_professional.sql` (`cli_id NOT NULL` y `use_professional_card` en `tbl_users`) y `0006_user_signatures.sql` (`tbl_user_signatures`) |
| 1.3 | `0007` (grupo "Administración", página "Datos de la clínica", permisos 100 y 101) y `0008` (perfiles Veterinario `…0002` y Auxiliar `…0003`); `permissions.constants.js` y `seed.js` al día |
| 1.4 | `CLINICA` primero en `LOCK_ORDER`; `req.user.cliId` desde la sesión; `auditContext(req).cliId` |
| 1.5 | Guardián `test/modules/clinical/clinicScope.guard.test.js` |
| 1.6 | `admin/clinicSettings`: `get_clinic_settings` (permiso 100) y `save_clinic_settings` (101), con NIT y dígito de verificación, zona horaria IANA y teléfono (`clinicSettingsTerms.js`) |
| 1.7 | Tarjeta profesional en `save_user` / `get_user`, auditada |
| 1.8 | `get_user_signature` y `save_user_signature` (permiso `security.users.edit`); tipo por cabecera, 200 KB, bitácora sin la imagen (`usersTerms.js`) |
| 1.9 | Pantalla `views/admin/clinicSettings/ClinicSettingsPage.jsx` y su ruta; ícono `Store` en el menú |
| 1.10 | Diálogo de usuario con tarjeta profesional y `UserSignatureField` (carga y vista previa) |
| 1.11 | ADR-0005 aceptado, `PROJECT_STATE`, `REUSE_CATALOG`, invariantes INV-D06 a INV-D08 en `database/migrations/README.md` |

Además, usuarios y permisos por usuario quedaron con alcance de clínica: un usuario de otra clínica responde 404.

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 22 suites, 112 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 16 archivos, 57 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 8 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| Menú del administrador | Grupo "Administración" con "Datos de la clínica" |
| Editar la clínica con NIT de dígito incorrecto / zona horaria inventada | 400 con el mensaje del campo |
| Editar la clínica con datos válidos; repetir lo mismo | "Datos de la clínica actualizados." · "No había cambios."; bitácora `CLINICA` con cada campo cambiado |
| Crear una veterinaria con tarjeta profesional y consultarla | `professionalCard` y `hasSignature` en la respuesta |
| Cargar firma PNG, reemplazarla, intentar un SVG | "Firma guardada." · "Firma reemplazada." · 400 |
| La veterinaria: ver la clínica / editarla / listar usuarios / cargar una firma | 200 · 403 · 403 · 403 |
| Usuario de otra clínica (insertado a mano): consultar, eliminar, ver permisos, cargar firma; listado | 404 en los cuatro · el listado no lo muestra |

## Desvíos y pendientes

- Sin prueba en el navegador ni corrida del verificador funcional en `npm run qa`: la pantalla se probó con tests de componente.
- Valores por defecto: una clínica; matriz de permisos de ADR-0005; estados, páginas y permisos con ids enteros.
