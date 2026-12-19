# DEC-026 — Una excepción de permiso de usuario puede conceder o negar

**Tipo:** Obligatoria · Base · **ADR:** [0003](../adr/0003-autorizacion-permisos.md), [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

Con permiso efectivo = perfil ∪ excepciones, a un usuario no se le podía quitar un permiso que le daba su perfil: la pantalla dejaba desmarcarlo, el servidor lo ignoraba y respondía "Permisos actualizados".

## Decisión

- **Permiso efectivo = (perfil ∪ concedidos) − negados.** Cada fila de `tbl_user_permissions` es una excepción con `usp_granted` (`1` concede, `0` niega; `CHECK`). Como máximo una excepción por usuario y permiso (`UNIQUE`). Si hay excepción, decide ella; si no, el perfil.
- **Al guardar**, el conjunto deseado de la pantalla se traduce a excepciones: deseado y el perfil no lo da → concede; no deseado y el perfil lo da → niega; lo demás → sin excepción. No quedan excepciones redundantes.
- El endpoint recibe las ventanas mostradas y solo toca los permisos de esas ventanas; enviar uno de otra ventana responde 400.
- La bitácora registra el cambio del **permiso efectivo** (`ASIGNAR` / `REVOCAR`), no el de la fila.
- La pantalla dice de dónde sale cada permiso: del perfil, quitado aunque el perfil lo da, o asignado solo a ese usuario.

## Descartado

- **Una tabla aparte de negaciones:** permitiría conceder y negar el mismo permiso a la vez.

## Qué implica

- Nadie lee `tbl_user_permissions` para decidir un permiso: se usa `effectivePermissions.service.js` (`hasEffectivePermission`, `getEffectivePermissionIds`, `findUsersWithPermission`).
- Una negación sobrevive a un cambio de perfil; si el nuevo perfil no da el permiso, no tiene efecto.
