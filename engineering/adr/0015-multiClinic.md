# ADR-0015: Varias clínicas en la misma aplicación

## Estado

`Aceptado` el 2026-12-22: Juan lo aprobó con los cinco valores de "Decisiones tomadas con Juan" ("Aprobar así", 2026-12-22). Implementado el 2026-12-22 ([reporte](0015-multiClinic/2026-12-22-alta/01-implementacion.md); [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md), [DEC-046](../decisiones/DEC-046-area-platform.md)).

**Aclaración (2026-12-22, al implementar):** la marca de perfil base quedó como clave `pro_base_key` (`ADMIN`, `VET`, `AUX`, `PLATFORM`) en vez de `pro_is_base`, y el perfil Administrador de cada clínica no se elimina ni se desactiva.

## Fecha

2026-12-22

## Contexto

Juan quiere vender la app a varias veterinarias ("la intención es vender a múltiples veterinarias […] para que no se mezcle toda la información", 2026-12-22) y pidió este ADR solo con la parte de varias clínicas ("Solo varias clínicas", 2026-12-22).

[ADR-0005](0005-clinicSettings.md) dejó el modelo preparado: `cli_id` en las raíces del dominio y la clínica resuelta desde la sesión. Pero decidió una sola clínica en la v1 y dejó fuera, en "Brechas identificadas", el alta de clínicas y el usuario en varias clínicas.

**Fuera de este ADR:** la paginación, los filtros y la búsqueda. Siguen como los fijan [DEC-013](../decisiones/DEC-013-paginacion.md), [DEC-022](../decisiones/DEC-022-filtros-listados.md) y [DEC-023](../decisiones/DEC-023-indices-catalogos.md), que este ADR no cambia.

## Problema

1. Cómo se separan los datos de cada veterinaria para que una nunca vea ni cambie los de otra.
2. Cómo se garantiza ese aislamiento sin depender de que cada service recuerde el filtro.
3. Cómo se demuestra que el aislamiento funciona.
4. Quién crea una clínica nueva y su primer usuario.
5. Qué pasa con lo que hoy es común a todas: perfiles, especies y razas.

## Estado actual

**CONFIRMADO** en el código el 2026-12-22:

- `tbl_clinics` existe con una fila sembrada; `admin/clinicSettings` solo ve y edita la clínica del usuario. No hay forma de crear otra.
- `cli_id NOT NULL` con FK en las raíces: `tbl_users`, `tbl_owners`, `tbl_pets`, `tbl_clinical_records`, `tbl_appointments`, `tbl_vaccines`, `tbl_prescriptions`. Los hijos lo heredan del padre. Las relaciones entre raíces usan FK compuestas (`(cli_id, own_id)`, `(cli_id, pet_id)`), y los índices de las raíces empiezan por `cli_id`.
- `verifyToken` (`common/middlewares/authjwt.middleware.js`) lee el usuario de la sesión en BD en cada petición y deja `req.user.cliId`. `auditContext(req)` lo pasa a los services como `ctx.cliId`.
- **El filtro es manual:** cada service suma `cli_id: ctx.cliId` a sus consultas, o lee por id y compara `row.cli_id === ctx.cliId` (`isInScope`). `master.service.js` lo hace con `clinicScoped`. Hay unas 35 lecturas `findUnique` por id en el área `clinical` que dependen de esa comparación posterior.
- **El guardián es débil:** `test/modules/clinical/clinicScope.guard.test.js` solo comprueba que cada service del área `clinical` contenga los textos `cli_id` y `cliId`, y que no lea `cliId` del body. No ve una consulta concreta que olvide el filtro, y no cubre `security/` ni `admin/`.
- **No hay pruebas de aislamiento** con dos clínicas: los tests son unitarios con mocks.
- **Perfiles comunes:** `tbl_profiles` no tiene `cli_id`. Con varias clínicas, el administrador de una que edite el perfil "Veterinario" cambiaría los permisos de los veterinarios de todas.
- **Especies y razas comunes**, y el perfil Administrador las puede gestionar (permisos 110–114 y 120–124): con varias clínicas, una clínica cambiaría el catálogo de las demás.
- `tbl_audit_log` no tiene `cli_id`; se consulta por entidad y registro, que ya están dentro del alcance.
- El correo del usuario es único en toda la base (`uq_users_email_active`): un usuario pertenece a una sola clínica.

## Decisión

1. **Una base compartida, con `cli_id` en las raíces** (la que ya está construida). Toda clínica vive en la misma base y el mismo despliegue.
   - Un cliente grande que exija su propia base recibe **otro despliegue** del mismo código con su propia `DATABASE_URL` y una sola clínica. No hace falta cambiar código, porque la aplicación ya funciona con alcance por clínica.

2. **Filtro central de clínica en el servidor**, además de los filtros que ya tienen los services:
   - Un middleware, después de `verifyToken`, abre un contexto por petición con `AsyncLocalStorage` (`common/services/clinicScope.service.js`) que guarda `req.user.cliId`. La clínica sale siempre de la sesión, como la identidad en [DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md); el cliente nunca la envía.
   - El cliente de Prisma (`common/configs/prismaClient.js`) se extiende con `$extends({ query })`. Para los modelos de una lista cerrada `CLINIC_SCOPED_MODELS` (las raíces con `cli_id`), toda operación:
     - de lectura, `update`, `upsert` o `delete` (también `findUnique` y `*Many`) recibe `cli_id` del contexto sumado a su `where`;
     - de creación recibe `cli_id` del contexto; si trae otro distinto, lanza un error.
   - **Falla cerrado:** una operación sobre un modelo de la lista sin clínica en el contexto lanza un error, salvo dentro de `runWithoutClinicScope(fn)`, que solo se permite en el área `platform` (decisión 4) y en el arranque (`bootstrap/`). Un test guardián lo vigila.
   - Las consultas en crudo (`$queryRaw`, `$executeRaw`) no pasan por la extensión: quedan prohibidas en las áreas `clinical`, `admin` y `security`, salvo las de `transaction.service.js`, que solo bloquean por id; el service sigue validando el alcance después del bloqueo.
   - Los filtros manuales y `isInScope` se conservan: son una segunda barrera y documentan la intención. Fuera del alcance se sigue respondiendo **404** ([`SECURITY_STANDARD`](../standards/SECURITY_STANDARD.md), regla 5; [ADR-0003](0003-autorizacion-permisos.md), decisión 13).

3. **Pruebas de aislamiento entre clínicas**, contra MySQL real, en el trabajo del CI que ya arma la base con el aprovisionador:
   - La semilla de la prueba crea dos clínicas, A y B, con un usuario de cada perfil y datos en cada módulo.
   - Para cada endpoint de `clinical/`, `admin/` y `security/`, un usuario de A que usa ids de B recibe 404 al leer, editar, eliminar o cambiar de estado; los listados de A nunca traen filas de B; un `cliId` enviado en el body se ignora.
   - Una prueba unitaria de la extensión cubre cada tipo de operación y el fallo cerrado.
   - El guardián de texto actual se reemplaza por uno que revisa todas las áreas de negocio y que exige que todo modelo con columna `cli_id` en `schema.prisma` esté en `CLINIC_SCOPED_MODELS`.

4. **Administración de la plataforma**, sin superusuario en código ([ADR-0003](0003-autorizacion-permisos.md), decisión 8):
   - Una clínica reservada, **"Plataforma"**, sembrada con un id fijo, que no atiende pacientes. Sus usuarios tienen el perfil **Administrador de plataforma**, que es un perfil más con permisos propios.
   - Área nueva **`platform`** (prefijo `/api/platform/`, pantallas en `client/src/views/platform/`), con el módulo `platform/clinics`. Crear un área nueva requiere aprobación ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), paso 6): Juan la aprobó con este ADR el 2026-12-22. Al implementar se registra en [`MODULE_STANDARD`](../standards/MODULE_STANDARD.md), "Dónde vive un módulo".
   - Permisos nuevos `platform.clinics.view`, `platform.clinics.create`, `platform.clinics.edit` y `platform.clinics.suspend`, solo para ese perfil.
   - **Crear una clínica** es una sola transacción con idempotencia ([ADR-0004](0004-integridad-transaccional.md)): la fila de la clínica, sus perfiles base (decisión 5), sus vacunas base y su **primer usuario Administrador** con una contraseña temporal que debe cambiar en el primer ingreso.
   - **Suspender una clínica** cambia su estado: `verifyToken` rechaza las sesiones de sus usuarios. Los datos no se borran.
   - El administrador de plataforma **no ve datos clínicos** de ninguna clínica: la lista de clínicas muestra datos de la clínica, cuántos usuarios tiene y su estado, nada más.
   - La clínica sembrada hoy pasa a ser la primera clínica cliente; los datos actuales no se mueven.

5. **Perfiles por clínica** (decidido con Juan el 2026-12-22): `cli_id` en `tbl_profiles`, con FK compuesta `(cli_id, pro_id)` desde `tbl_users`. Al crear una clínica se copian los perfiles base (Administrador, Veterinario, Auxiliar) con sus permisos; cada clínica los ajusta o crea otros sin afectar a las demás. Hoy la semilla y las migraciones de permisos usan el id fijo del perfil Administrador (`…0001`); ese perfil queda como el de la clínica existente, y las clínicas nuevas reciben sus perfiles con ids propios, reconocidos por una marca `pro_is_base`.

6. **Especies y razas siguen comunes** a todas las clínicas, pero solo las gestiona el administrador de plataforma; el Administrador de cada clínica solo las consulta. Las vacunas siguen siendo de cada clínica.

7. **Un usuario pertenece a una sola clínica**, y el correo sigue siendo único en toda la base. Quien trabaja en dos clínicas usa dos cuentas con correos distintos. Un usuario en varias clínicas (`tbl_user_clinics`) queda para después si hace falta.

8. **Regla para tablas nuevas:** toda raíz nueva del dominio lleva `cli_id NOT NULL`, entra en `CLINIC_SCOPED_MODELS` en la misma migración, y sus índices empiezan por `cli_id`. Se registra como ficha DEC al implementar.

### Decisiones tomadas con Juan

Propuestas como valores por defecto y aprobadas por Juan el 2026-12-22.

| # | Pregunta | Decisión |
| --- | --- | --- |
| 1 | Perfiles comunes a todas las clínicas o propios de cada una | Propios de cada clínica, copiados de los tres base al crearla (decisión 5) |
| 2 | Quién gestiona especies y razas | Solo el administrador de plataforma (decisión 6) |
| 3 | Una persona en varias clínicas con una sola cuenta | No por ahora: una cuenta por clínica (decisión 7) |
| 4 | Crear el área `platform` | Sí: área `platform`, prefijo `/api/platform/` (decisión 4) |
| 5 | Qué pasa con los datos de una clínica que deja de ser cliente (exportar, conservar, borrar) | Se suspende y se conserva; la exportación y la supresión quedan para un ADR con asesoría legal (Ley 1581 y conservación de la historia clínica) |

## Justificación

- La base compartida ya está construida y probada (ADR-0005): seguirla es lo más barato de operar, una sola migración y un solo respaldo para todos los clientes, y es lo que permite vender a muchas clínicas pequeñas a bajo costo.
- Su riesgo es que un filtro olvidado muestre datos de otra clínica. El filtro central lo cierra en un solo lugar, la falla cerrada evita el olvido en código nuevo, y las pruebas con dos clínicas lo demuestran en cada push.
- La clínica "Plataforma" y un perfil con permisos reutilizan el modelo de autorización que ya existe, sin un `if (esSuperAdmin)` en el código.
- Los perfiles por clínica cierran una fuga real: hoy un administrador puede cambiar los permisos de un perfil que usarían todas las clínicas.

## Alternativas consideradas

### Una base por clínica

Aísla mejor y facilita exportar o borrar un cliente. Se descarta como regla general porque cada clínica nueva es una base más que crear, migrar, respaldar y vigilar, y el código tendría que elegir la conexión en cada petición. Se mantiene como opción puntual para un cliente grande, con un despliegue aparte (decisión 1).

### Un esquema por clínica

En MySQL un esquema es una base, así que tiene los mismos costos que la alternativa anterior.

### Solo los filtros manuales, con un guardián mejor

Es lo que hay hoy. Un guardián por texto no ve una consulta concreta sin filtro, y cada service nuevo es una oportunidad de olvidarlo. Se descarta como única barrera.

### Filtro en la base (vistas o seguridad por filas)

MySQL no tiene seguridad por filas. Simularla con vistas por clínica obligaría a mantener vistas y usuarios de BD por cada cliente.

### Superusuario en código

Un usuario que salta el alcance y los permisos. Lo prohíbe ADR-0003 y haría que un error de ese usuario expusiera a todos los clientes.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinics ||--o{ tbl_users : "cli_id"
  tbl_clinics ||--o{ tbl_profiles : "cli_id (nuevo)"
  tbl_profiles ||--o{ tbl_users : "(cli_id, pro_id)"
  tbl_clinics ||--o{ tbl_owners : "cli_id"
  tbl_clinics ||--o{ tbl_pets : "cli_id"
  tbl_clinics ||--o{ tbl_clinical_records : "cli_id"
  tbl_clinics ||--o{ tbl_appointments : "cli_id"
  tbl_clinics ||--o{ tbl_vaccines : "cli_id"
  tbl_clinics ||--o{ tbl_prescriptions : "cli_id"
```

```mermaid
sequenceDiagram
  participant C as Cliente
  participant V as verifyToken
  participant S as clinicScope (middleware)
  participant Svc as Service
  participant P as Prisma extendido
  C->>V: petición con cookie
  V->>S: req.user.cliId (de la sesión en BD)
  S->>Svc: contexto con cliId
  Svc->>P: findMany / update / create
  P->>P: suma cli_id del contexto o falla
```

## Reglas de negocio

- Toda clínica cliente tiene al menos un usuario Administrador activo.
- Una clínica suspendida no permite iniciar sesión a sus usuarios; sus datos se conservan.
- La clínica "Plataforma" no tiene propietarios, mascotas ni registros clínicos.

## Seguridad

- La clínica sale de la sesión en cada petición; un cambio de clínica o una suspensión aplica sin esperar a que venza el token.
- Fuera del alcance, 404. Ningún filtro del cliente amplía el alcance (SEC-14).
- El administrador de plataforma no lee datos clínicos ni personales de los propietarios.
- La contraseña temporal del primer usuario se entrega fuera de la app y se cambia en el primer ingreso.

## Autorización

Permisos nuevos en un rango propio para `platform` (por ejemplo 900–909), solo en el perfil Administrador de plataforma. Los permisos de gestionar especies y razas salen del perfil Administrador de las clínicas.

## Auditoría

Crear, editar y suspender una clínica, y crear su primer usuario, van a la bitácora en la misma transacción. Recomendado para después: `cli_id` en `tbl_audit_log`, para que cada clínica pueda ver su propia bitácora.

## Validaciones

Los datos de la clínica se validan como en `admin/clinicSettings` (NIT con dígito de verificación, zona horaria IANA, teléfono). El correo del primer usuario no puede existir en ninguna clínica.

## Integridad de datos

FK compuesta `(cli_id, pro_id)` de usuarios a perfiles; el resto de FK compuestas de ADR-0005 se mantiene. `CLINIC_SCOPED_MODELS` coincide con los modelos que tienen `cli_id`, verificado por test.

## Transacciones

Crear una clínica: `withTransaction` con clave de idempotencia; la clínica es una fila nueva, sin bloqueo previo. Suspender: bloquea la fila de la clínica (`CLINICA`, primera en `LOCK_ORDER`, [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)).

## Concurrencia

Dos altas con la misma clave de idempotencia crean una sola clínica. El correo único evita dos primeros usuarios iguales.

## Fuente de verdad

La clínica del usuario en `tbl_users.cli_id`, leída en cada petición. Nunca el token ni la petición.

## Inmutabilidad

El `cli_id` de un registro no cambia nunca. Mover datos entre clínicas no se ofrece.

## Consecuencias

### Positivas

- La app se puede vender a varias clínicas sin rehacer tablas.
- El aislamiento queda en un solo lugar y probado con dos clínicas en cada push.
- Un cliente grande puede tener su propia base sin cambiar el código.

### Negativas

- La extensión de Prisma es una pieza central: un error en ella afecta a todas las consultas. Por eso tiene sus propias pruebas y falla cerrado.
- Las pruebas de aislamiento corren contra MySQL y hacen más lento el CI.
- Perfiles por clínica obliga a migrar `tbl_profiles` y a cambiar cómo el código encuentra al Administrador.

## Riesgos

- Una consulta en crudo nueva que salte la extensión: la prohíbe el guardián.
- Un modelo nuevo con `cli_id` que no entre en la lista: el guardián compara la lista con `schema.prisma`.
- Un `include` hacia una raíz de otra clínica: lo impiden las FK compuestas entre raíces.
- Una tarea futura sin petición (cron, colas) sin contexto: falla cerrado; debe abrir el contexto de la clínica que procesa.

## Impacto técnico

### Frontend

Pantallas del área `platform`: lista de clínicas, alta con el primer usuario, editar y suspender. Cambio de contraseña obligatorio en el primer ingreso. Las pantallas de especies y razas quedan solo de consulta para las clínicas.

### Backend

`clinicScope.service.js` (contexto y `runWithoutClinicScope`), middleware de alcance, extensión en `prismaClient.js`, módulo `platform/clinics`, rechazo de clínicas suspendidas en `verifyToken`, perfiles por clínica en `security/profiles` y `security/users`, guardianes nuevos.

### Base de datos

Migraciones: estado de la clínica y clínica "Plataforma"; `cli_id` en `tbl_profiles` con los perfiles actuales asignados a la clínica existente y FK compuesta desde `tbl_users`; marca de contraseña temporal en `tbl_users`; páginas y permisos de `platform`; quitar a las clínicas los permisos de gestionar especies y razas.

### Infraestructura

Pruebas de aislamiento en el trabajo del CI que tiene MySQL. Un despliegue aparte solo si un cliente pide su propia base.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Clínicas | Una, sembrada | Varias, creadas por la plataforma | Área `platform`, alta en una transacción |
| Filtro de clínica | Manual en cada service | Central en Prisma, falla cerrado, más los manuales | Contexto, middleware, extensión |
| Pruebas | Guardián por texto, unitarias | Dos clínicas contra MySQL en el CI | Suite de aislamiento, guardianes nuevos |
| Perfiles | Comunes | Por clínica | Migración y cambios en seguridad |
| Especies y razas | Las gestiona cada Administrador | Solo la plataforma | Permisos |
| Suspensión | No existe | Bloquea el ingreso | Estado y `verifyToken` |

## Brechas identificadas

- Usuario en varias clínicas con una sola cuenta.
- Bitácora consultable por clínica (`cli_id` en `tbl_audit_log`).
- Exportación y supresión de los datos de una clínica que se va (pendiente legal).
- Facturación de la suscripción de cada clínica: no es parte de este ADR.

## Plan de implementación

Fase 8 de [`docs/plan-v1.md`](../../docs/plan-v1.md), terminada el 2026-12-22. El detalle irá en `0015-multiClinic/<fecha>-alta/desglose.md`.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-22 | Alta: varias clínicas | [`0015-multiClinic/2026-12-22-alta/`](0015-multiClinic/2026-12-22-alta/01-implementacion.md) | Terminado (201 pruebas de aislamiento contra MySQL; sin prueba en navegador) |

## ADR relacionados

[ADR-0003](0003-autorizacion-permisos.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0005](0005-clinicSettings.md), [ADR-0006](0006-veterinaryCatalogs.md), [ADR-0014](0014-domainIds.md).

## Referencias

[DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md), [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md), [`SECURITY_STANDARD`](../standards/SECURITY_STANDARD.md) regla 5, SEC-14 en [`SECURITY_INVARIANTS`](../invariants/SECURITY_INVARIANTS.md).
