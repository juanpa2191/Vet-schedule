# DEC-029 — Modo oscuro, elegido por cada usuario y guardado en `tbl_users`

**Tipo:** Vigente · Base

## Decisión

- **Dos modos, claro y oscuro**: un botón con sol o luna en el encabezado, junto a las notificaciones. Sin modo "sistema".
- **Guardado en el usuario:** `tbl_users.use_theme_mode` (`light` | `dark`, por defecto `light`, con `CHECK`). Sigue al usuario entre equipos.
- **Endpoint de autoservicio** `PUT /api/auth/update_theme_mode` (solo `verifyToken`; el usuario sale de `req.user`). `login` y `verify_token` devuelven `themeMode`, y el cliente lo aplica al iniciar la sesión. Sin sesión, claro.
- **Preferencia visual, no auditoría:** no va a la bitácora y no cambia la autoría; el `UPDATE` asigna `use_update_at = use_update_at` para evitar el `ON UPDATE`.
- **El botón cambia el tema de inmediato** y lo guarda en segundo plano; si el servidor falla, vuelve al anterior y avisa.
- **Paleta oscura con las mismas claves** (`colorSchemes.dark`): `.light` es fondo teñido oscuro y `.dark` el acento claro; los grises van de superficie a texto. Todo lo que usa claves de paleta cambia sin tocar el componente.
- **Color resuelto del tema activo** con `useSchemePalette` para lo que se lee fuera del CSS (gráficos, contraste calculado): `theme.palette` es siempre la clara.

## Descartado

- **Solo en `localStorage`:** no sigue al usuario.
- **Tabla aparte de preferencias:** la asignación explícita de `use_update_at` resuelve lo mismo con una columna.

## Qué implica

- Ningún color fijo (hex, `white`, `common.white` sobre un `.dark`) en un componente. Toda pantalla nueva se revisa en los dos temas.
