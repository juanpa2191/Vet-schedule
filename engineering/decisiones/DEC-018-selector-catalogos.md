# DEC-018 — Los selectores de catálogos devuelven solo activos, sin paginar y con tope fijo

**Tipo:** Obligatoria · Base · **ADR:** [0003](../adr/0003-autorizacion-permisos.md) · Excepción acotada a [DEC-013](DEC-013-paginacion.md)

## Contexto

Todo catálogo se usa en selects de otros módulos. Un select no pagina: necesita las pocas filas activas para filtrarlas mientras el usuario escribe.

## Decisión

- Cada catálogo expone `GET /api/admin/<módulo>/get_<plural>_select`.
- **Solo activos**, más el registro `includeId` si no está eliminado (el valor que ya tiene el formulario que se edita: desactivar un catálogo no afecta a los registros existentes).
- **Sin `paginate`, con tope fijo** `take: MAX_ROWS` y orden por nombre. Solo para catálogos pequeños; uno que pueda superar el tope usa búsqueda paginada en el servidor.
- **Respuesta:** `[{ value, label, ... }]`.
- **Solo `verifyToken`, sin `requirePermission`**, declarado en un comentario de la ruta: un catálogo de nombres no es sensible y lo necesita todo formulario que lo referencia, cada uno protegido por su permiso.
- Cliente: `SelectSocket` con `socketEvent: 'refresh-<plural>'`, que el controller emite al guardar o eliminar.

## Descartado

- **Autocompletar sobre `paginate` para listas de pocas filas:** una petición por tecla sin necesidad.
- **Exigir el permiso `view` del catálogo:** obligaría a darlo a quien solo lo usa en otro formulario.

## Dónde

`common/services/master.service.js` (`select`) · `common/utils/masterRouter.utils.js`
