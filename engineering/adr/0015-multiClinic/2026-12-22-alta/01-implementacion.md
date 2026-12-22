# ADR-0015 · Alta de varias clínicas — reporte de implementación

**Fecha:** 2026-12-22 · **Pedido:** Juan aprobó el ADR con sus cinco decisiones ("Aprobar así") y pidió implementarlo ("Sí, impleméntala").

## Implementado

| Ficha del plan | Qué quedó |
| --- | --- |
| 8.1 – 8.3 | `common/services/clinicScope.service.js`: contexto por petición (`AsyncLocalStorage`), `CLINIC_SCOPED_MODELS` y la extensión de Prisma que suma `cli_id` en lecturas, escrituras y creaciones, y falla cerrado. `verifyToken` abre el contexto; el login, el seed y el área `platform` corren fuera de él ([DEC-045](../../../decisiones/DEC-045-alcance-clinica-central.md)) |
| 8.4 | `test/common/services/clinicScope.guard.test.js` reemplaza al guardián de texto de ADR-0005 |
| 8.5 – 8.6 | `0025_multi_clinic.sql`: idempotencia en `tbl_clinics`, clínica Plataforma (`…00f0`), `cli_id` y `pro_base_key` en `tbl_profiles`, nombre único por clínica, FK `(cli_id, pro_id)` desde `tbl_users`, `use_must_change_password` |
| 8.7 | `security/profiles` y `security/users` con perfiles por clínica (los filtra la extensión); el perfil Administrador no se elimina ni se desactiva |
| 8.8 | `0026_seed_platform.sql`: grupo Plataforma, página Clínicas, permisos 900–903, perfil Administrador de plataforma (`…00f1`); las clínicas pierden gestionar especies y razas. `security/permissions` no muestra ni deja asignar permisos de la plataforma fuera de ella |
| 8.9 | `verifyToken` y el login exigen la clínica activa; `requirePermission` responde 403 mientras haya contraseña temporal; cambiarla quita la marca |
| 8.10 – 8.12 | `platform/clinics`: listar, consultar, crear (clínica, perfiles base con permisos, vacunas base y primer Administrador con contraseña temporal, en una transacción idempotente), editar y suspender o reactivar (suspender borra las sesiones de sus usuarios). `requirePlatform` en cada ruta ([DEC-046](../../../decisiones/DEC-046-area-platform.md)) |
| 8.13 – 8.14 | Cliente: página Clínicas (filtros, pestañas Activas y Suspendidas, tabla y tarjetas), diálogo de alta y edición, diálogo de la contraseña temporal (se muestra una vez), cambio de contraseña obligatorio que no se puede cerrar |
| 8.15 | `test/isolation/` (`npm run test:isolation`) y su paso en el CI |
| 8.16 | Esta carpeta, DEC-045, DEC-046, `PROJECT_STATE`, invariantes, catálogo de reutilizables |

## Desvíos del ADR

- **`pro_base_key` en lugar de `pro_is_base`:** una clave (`ADMIN`, `VET`, `AUX`, `PLATFORM`) en vez de una marca, para que la semilla y las migraciones futuras encuentren el Administrador de cada clínica sin depender del nombre. `UNIQUE (cli_id, pro_base_key)`.
- **Primer usuario de la plataforma:** lo siembra `prisma/seed.js` con `SEED_PLATFORM_EMAIL` y `SEED_PLATFORM_PASSWORD` del `.env` (la contraseña se genera en el primer arranque de desarrollo). Sin esas variables, el seed avisa y no lo crea.
- **Vacunas base:** cada clínica nueva arranca con las cinco vacunas de `0011_seed_vaccines.sql` (`BASE_VACCINES`).

## Verificación

- **Servidor:** lint sin avisos; 37 suites y 268 tests unitarios (antes 34 y 223), con la extensión, el guardián, el alta de clínicas, `requirePlatform`, la contraseña temporal y los permisos de la plataforma.
- **Aislamiento:** `npm run test:isolation` contra MySQL 8.4, 201 tests: detalle por id de 21 endpoints (404 desde la otra clínica), 48 escrituras con ids ajenos (404 y las filas de la otra clínica intactas), 27 listados y selectores en las dos direcciones, 8 referencias cruzadas rechazadas, idempotencia, `cliId` en el cuerpo ignorado, el área `platform` cerrada para una clínica, y la suspensión. No encontró ninguna fuga.
- **Cliente:** lint sin avisos, 29 archivos y 98 tests (antes 26 y 88), build correcto.
- **En vivo** (MySQL 8.4 en docker): migraciones desde cero, `prisma migrate diff` sin diferencias, alta de una clínica, contraseña temporal, suspensión y reactivación por la API.

## Pendiente

- Recorrer las pantallas nuevas en un navegador.
- El paso de aislamiento del CI corre por primera vez con este commit.
- Bitácora consultable por clínica (`cli_id` en `tbl_audit_log`), usuario en varias clínicas y exportación o supresión de los datos de una clínica que se va (ADR-0015, "Brechas identificadas").
