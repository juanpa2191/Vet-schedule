# DEC-014 — Los listados muestran el autor por nombre, resuelto en el backend

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Decisión

- **El backend resuelve el nombre** en la misma consulta, con la relación `updated_by_user: USER_NAME_SELECT`, y devuelve `updatedByName` armado con `userFullName` (`common/utils/user.utils.js`), además de `updatedBy`.
- **El cliente muestra la celda estándar** `LastModifiedCell`: el nombre del autor (o **"Sistema"** si no tiene) y la fecha en hora local.
- Nunca se muestra un id de usuario crudo.

## Descartado

- **Que el cliente traduzca ids a nombres** con otra consulta: exige un endpoint de usuarios solo para eso y una petición más por pantalla.

## Dónde

`common/utils/user.utils.js` · `client/src/ui-component/extended/LastModifiedCell.jsx`
