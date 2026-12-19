# Migraciones

Estándar completo: [`engineering/standards/DATABASE_STANDARD.md`](../../engineering/standards/DATABASE_STANDARD.md).

- Provisionar desde cero: `../bdtemplate.sql` y después todas las migraciones en orden numérico.
- En desarrollo lo hace solo el servidor al arrancar (`DB_AUTO_SETUP=true`, [DEC-037](../../engineering/decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)), o a mano con `npm run db:setup` en `server/`. Lo aplicado queda en `tbl_schema_migrations` con su huella SHA-256: una migración aplicada que cambia de contenido detiene el arranque.
- Nombre: `NNNN_descripcion_corta.sql`, número siguiente al más alto. Un archivo = un cambio lógico. Encabezado obligatorio (qué hace, de qué depende, qué asume).
- Una migración aplicada no se edita: se corrige con otra.
- Después de aplicar una migración que cambia estructura: `npx prisma db pull` y `npx prisma generate` en `server/`, y renombrar las relaciones de autoría.

## Invariantes declaradas en el esquema

| ID | Restricción | Migración |
| --- | --- | --- |
| INV-D01 | `uq_profiles_name_active`: nombre de perfil único entre no eliminados | `bdtemplate.sql` |
| INV-D02 | `uq_users_email_active`: correo de usuario único entre no eliminados | `bdtemplate.sql` |
| INV-D03 | `ck_user_permissions_granted`: una excepción concede (1) o niega (0) | `bdtemplate.sql` |
| INV-D04 | `ck_users_theme_mode`: tema `light` o `dark` | `bdtemplate.sql` |
| INV-D05 | `ck_pages_item_url`: una página de tipo `item` tiene URL | `bdtemplate.sql` |
