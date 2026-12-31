# Registro de decisiones de implementación

Qué se decidió al construir, y qué quedó como regla para lo que se construya después. Cada ficha es corta: contexto, decisión, lo que se descartó y lo que implica para quien escriba código nuevo. Plantilla: [`../templates/DECISION_TEMPLATE.md`](../templates/DECISION_TEMPLATE.md).

**No reemplaza a los ADR.** [`../adr/`](../adr/README.md) explica la arquitectura y su porqué. Esta carpeta registra lo que ya está hecho y es regla, y enlaza al ADR del que sale.

## Cómo usar este registro

- **Antes de construir un módulo o endpoint nuevo**, leer las fichas **Obligatoria**: son las que exige el checklist de [`ENDPOINT_STANDARD`](../standards/ENDPOINT_STANDARD.md).
- **Una decisión nueva** va en una ficha nueva `DEC-NNN-tema.md`, con el número siguiente, y se agrega a la tabla. El número no se reutiliza.
- **Una decisión que cambia** no se reescribe: se crea una ficha que la reemplaza y la vieja pasa a `Reemplazada por DEC-NNN` (o "Reemplazada en parte", diciendo qué parte).
- **Una decisión que se retira sin reemplazo** pasa a `Retirada`, con fecha y motivo al principio.
- **Las fichas Base** vienen de la plantilla. Al adoptarla se aceptan (se cambia "Base" por la fecha de adopción) o se reemplazan con una ficha propia.
- **El código y las fichas se verifican juntos** con un test guardián (`decisionReferences.guard.test.js`, en [`../tooling/`](../tooling/README.md)): falla si el código cita una ficha que no existe, una `Retirada`, o una reemplazada del todo sin citar también la que la reemplaza.
- Las decisiones de **negocio** pendientes no son fichas DEC: van en el backlog con otro prefijo.

## Fichas base

| # | Decisión | Tipo | ADR |
| --- | --- | --- | --- |
| [DEC-001](DEC-001-prisma-acceso-unico.md) | Prisma es el único acceso a la base de datos | Obligatoria | 0004 |
| [DEC-002](DEC-002-sesiones-access-refresh.md) | Sesiones: access 15 min + refresh 7 días rotado, varias por usuario | Vigente | 0001 |
| [DEC-003](DEC-003-login-bloqueo-progresivo.md) | Login con bloqueo progresivo por cuenta y respuesta uniforme | Vigente | 0001 |
| [DEC-004](DEC-004-recuperacion-contrasena.md) | Código de recuperación con hash, 5 intentos y uno por usuario | Vigente | 0001 |
| [DEC-005](DEC-005-identidad-desde-sesion.md) | La identidad y el autor salen siempre de la sesión | Obligatoria | 0001, 0002 |
| [DEC-006](DEC-006-columnas-autoria-eliminacion.md) | Seis columnas de autoría con FK y eliminación lógica con evidencia | Obligatoria | 0002 |
| [DEC-007](DEC-007-bitacora-funcional.md) | Bitácora escrita desde el service, en la misma transacción | Obligatoria | 0002 |
| [DEC-008](DEC-008-eventos-seguridad.md) | Qué eventos de seguridad se registran | Vigente | 0001, 0002 |
| [DEC-009](DEC-009-zona-horaria-utc.md) | La BD trabaja en UTC; la hora local se aplica al mostrar | Obligatoria | 0002 |
| [DEC-010](DEC-010-nombres-tablas-columnas.md) | Prefijo único por tabla y sufijos fijos de autoría | Obligatoria | 0002 |
| [DEC-011](DEC-011-endurecimiento-base.md) | Endurecimiento base: helmet, rate limit, CORS, sockets, proceso | Obligatoria | 0001 |
| [DEC-012](DEC-012-transacciones-bloqueos.md) | Transacciones con utilidad única, `REPEATABLE READ` y bloqueo | Obligatoria | 0004 |
| [DEC-013](DEC-013-paginacion.md) | Paginación con helper único y tope de 100 filas | Obligatoria | — |
| [DEC-014](DEC-014-autor-por-nombre.md) | Los listados muestran el autor por nombre | Obligatoria | 0002 |
| [DEC-015](DEC-015-reintento-interbloqueo.md) | Reintento acotado del interbloqueo, solo en operaciones idempotentes | Obligatoria | 0004 |
| [DEC-016](DEC-016-idempotencia-por-clave.md) | Idempotencia por clave en creación y transición | Obligatoria | 0004 |
| [DEC-017](DEC-017-areas-idioma-nombres.md) | Áreas registradas, código en inglés y nombres fijados | Obligatoria | — |
| [DEC-018](DEC-018-selector-catalogos.md) | Selectores de catálogos: solo activos, sin paginar, tope fijo | Obligatoria | 0003 |
| [DEC-019](DEC-019-catalogos-orden-bloqueo.md) | Los catálogos van al final de `LOCK_ORDER` | Obligatoria | 0004 |
| [DEC-020](DEC-020-patron-maestro-servidor.md) | Catálogos declarativos (`defineMaster`); cambio de estado con permiso propio | Obligatoria | 0002, 0004 |
| [DEC-021](DEC-021-vista-maestro-cliente.md) | Pantallas de catálogos sobre `MasterPage` | Obligatoria | — |
| [DEC-022](DEC-022-filtros-listados.md) | Filtros por campo, pestañas por estado, filtros en `AND` | Obligatoria | — |
| [DEC-023](DEC-023-indices-catalogos.md) | Índice (estado, nombre) en los catálogos | Obligatoria | — |
| [DEC-024](DEC-024-aritmetica-monetaria.md) | Aritmética decimal exacta y un solo redondeo por línea | Obligatoria | — |
| [DEC-025](DEC-025-estados-clave-simbolica.md) | Estados de visibilidad con clave simbólica, verificados al arrancar | Obligatoria | 0002 |
| [DEC-026](DEC-026-permisos-usuario-conceder-negar.md) | Una excepción de permiso de usuario concede o niega | Obligatoria | 0003 |
| [DEC-027](DEC-027-reportes-listados.md) | Reportes de listados en Excel y PDF, con sus filtros | Obligatoria | 0003 |
| [DEC-028](DEC-028-agregado-modal-ruta-pestanas.md) | Agregado en modal con dirección propia y pestañas | Vigente | — |
| [DEC-029](DEC-029-modo-oscuro.md) | Modo oscuro por usuario | Vigente | — |
| [DEC-030](DEC-030-ci-health-check.md) | CI con npm ci y health check público | Obligatoria | — |
| [DEC-031](DEC-031-mayusculas-nombres-archivo.md) | Nombres de archivo e imports con las mismas mayúsculas | Obligatoria | — |
| [DEC-032](DEC-032-linter-servidor.md) | ESLint en el servidor | Obligatoria | — |
| [DEC-033](DEC-033-resumen-ci.md) | Resumen con gráficos en cada ejecución del CI | Vigente | — |
| [DEC-034](DEC-034-code-smells-sonarjs.md) | Code smells con sonarjs, como advertencias | Obligatoria | — |
| [DEC-035](DEC-035-ci-migraciones-prisma.md) | El CI arma la BD con las migraciones y comprueba `schema.prisma` | Obligatoria | — |
| [DEC-036](DEC-036-mensajes-duplicado-unique.md) | Cada índice `UNIQUE` declara el mensaje de su duplicado | Obligatoria | 0004 |

## Fichas del proyecto

Desde `DEC-037`.

| # | Fecha | Decisión | Tipo | ADR |
| --- | --- | --- | --- | --- |
| [DEC-037](DEC-037-aprovisionamiento-automatico-desarrollo.md) | 2026-12-01 | Aprovisionamiento automático de la BD en desarrollo | Vigente | 0004 |
| [DEC-038](DEC-038-dandelion-base-visual.md) | 2026-12-01 | Dandelion Pro como base visual, migrado a React 19 + Vite + MUI 7 | Vigente | — |
| [DEC-039](DEC-039-pwa-opcional.md) | 2026-12-01 | PWA opcional, activada con `VITE_PWA` | Vigente | — |
| [DEC-040](DEC-040-movil-primero.md) | 2026-12-01 | Móvil primero: cada pantalla se diseña y construye desde el celular | Obligatoria | — |
| [DEC-041](DEC-041-biblioteca-componentes.md) | 2026-12-01 | Biblioteca de componentes reutilizables y tests del cliente | Obligatoria | — |
| [DEC-042](DEC-042-area-clinical.md) | 2026-12-19 | Área `clinical` para la atención veterinaria | Obligatoria | 0005, 0009 |
| [DEC-043](DEC-043-nombres-dominio-veterinaria.md) | 2026-12-19 | Nombres, prefijos, bloqueos y rangos de permisos del dominio veterinario | Obligatoria | 0005–0014 |
| [DEC-044](DEC-044-uuid-todas-las-tablas.md) | 2026-12-19 | UUID v7 como clave de todas las tablas de datos; catálogos de código con enteros fijos | Obligatoria | 0014 |
| [DEC-045](DEC-045-alcance-clinica-central.md) | 2026-12-22 | Alcance de clínica central en Prisma, que falla cerrado | Obligatoria | 0015 |
| [DEC-046](DEC-046-area-platform.md) | 2026-12-22 | Área `platform` para administrar las clínicas | Obligatoria | 0015 |
| [DEC-047](DEC-047-area-inventory.md) | 2026-12-23 | Área `inventory` para el inventario de la clínica | Obligatoria | 0016 |
| [DEC-048](DEC-048-area-billing.md) | 2026-12-23 | Área `billing` para la caja y la facturación | Obligatoria | 0017 |
| [DEC-049](DEC-049-almacenamiento-archivos.md) | 2026-12-25 | Archivos subidos en `FILES_DIR`, detrás de `fileStorage.service`, nunca como estáticos | Obligatoria | 0020 |
| [DEC-050](DEC-050-opciones-filtros-segun-datos.md) | 2026-12-29 | Los desplegables de filtro ofrecen los valores que hay en los datos | Obligatoria | 0024 |
| [DEC-051](DEC-051-filtros-en-encabezado.md) | 2026-12-29 | Filtros en el encabezado de la tabla; en el teléfono, panel desde abajo | Obligatoria | 0024 |
| [DEC-052](DEC-052-crear-desde-desplegable.md) | 2026-12-29 | "+" en los desplegables para crear lo que falta | Obligatoria | 0024 |
| [DEC-053](DEC-053-campos-visibles-en-movil.md) | 2026-12-29 | Se pregunta qué campos se ven en el teléfono; semáforo en la tarjeta | Obligatoria | 0024 |
| [DEC-054](DEC-054-titulo-sin-migas.md) | 2026-12-29 | Título en el panel y en el header, sin migas de pan | Obligatoria | 0024 |
| [DEC-055](DEC-055-despliegue-vps.md) | 2026-12-30 | Despliegue continuo en un VPS propio por SSH desde el CI | Obligatoria | — |
