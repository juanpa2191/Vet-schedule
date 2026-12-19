# DEC-005 — La identidad y el autor salen siempre de la sesión, nunca del cliente

**Tipo:** Obligatoria · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md), [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

Endpoints que tomaban de `req.body` o `req.query` sobre quién actuar o quién era el autor: cualquiera operaba sobre otro usuario o dejaba la auditoría a nombre de otro.

## Decisión

- **Backend:** el usuario que hace la petición y el autor de la auditoría salen siempre de `req.user` (lo llena `verifyToken`). En la bitácora, `auditContext(req)`.
- **Cliente:** no envía la identidad de quien hace la petición en ningún campo ni encabezado (`useBy`, `updatedBy`, `userId`…), ni en escrituras ni en lecturas.
- Solo viaja el id del registro **objetivo** (el usuario que se edita).

## Descartado

- **Que el cliente envíe el autor "por si acaso" aunque el backend lo ignore:** da a entender que el cliente decide, y alguien terminaría usándolo.

## Qué implica

- Tests de regresión en los controllers verifican que un autor o sujeto falsificado en el body se ignora.

## Dónde

`common/services/audit.service.js` (`auditContext`) · controllers · `client/src/api/services/httpCliente.js`
