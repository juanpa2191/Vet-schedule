# Catálogo de reutilizables

Lista de las funciones, hooks y componentes compartidos que ya existen, para qué sirven y cómo se usan. **Se consulta antes de escribir uno nuevo** ([`AGENT_WORKFLOW`](AGENT_WORKFLOW.md), paso 2, "Descubrir"). Un test guardián (`server/test/common/reuseCatalog.guard.test.js`) falla si algo compartido no está aquí, si una fila nombra algo que ya no existe o si un nombre no sigue su patrón ("Nombres"): el catálogo no se desactualiza.

## Reglas

1. **Buscar primero aquí.** Antes de escribir una función, un hook o un componente, buscar en este catálogo por lo que hace (por ejemplo "fecha", "moneda", "filtro", "diálogo").
2. **Si existe, se usa** tal como dice la columna "Cómo se usa". No se copia para cambiarle un detalle.
3. **Si existe algo parecido pero no alcanza,** no se crea otro al lado: se propone extender el existente. Cambiar algo compartido afecta a todos sus usuarios, así que lo decide quien planifica (una ficha propia, con sus tests).
4. **Si no existe y lo van a usar dos módulos o más,** se crea en la carpeta compartida que corresponde (tabla de abajo), con su test, y **se registra aquí en el mismo cambio**. Si lo usa un solo módulo, se queda dentro del módulo y no entra al catálogo.
5. **Si está en "Pendientes",** su forma ya está decidida en el estándar que se enlaza: se construye así, no de otra manera, y pasa a la sección de disponibles.

| Qué | Servidor | Cliente |
| --- | --- | --- |
| Función pura (formato, cálculo, validación) | `server/src/common/utils/<tema>.utils.js` | `client/src/utils/<tema>.js` |
| Lógica con BD o efecto (transacción, bitácora) | `server/src/common/services/<tema>.service.js` | — |
| Middleware | `server/src/common/middlewares/<tema>.middleware.js` | — |
| Constantes compartidas | `server/src/common/constants/<tema>.constants.js` | `client/src/utils/constants.js` |
| Hook | — | `client/src/hooks/use<Algo>.js` |
| Componente | — | `client/src/ui-component/<grupo>/<Componente>.jsx`: `forms/` (campos), `display/` (datos y estados), `calendar/`, `charts/`, `cards/`, `extended/` (listados y diálogos) |

## Nombres

Lo compartido se nombra por **lo que hace**, con el patrón de su tipo, para que quien busque en este catálogo lo encuentre y no cree otro con otro nombre (`fMoney` y `formatCurrency` serían el mismo formateador dos veces). Código en inglés ([DEC-017](decisiones/DEC-017-areas-idioma-nombres.md)); mayúsculas de los archivos según [DEC-031](decisiones/DEC-031-mayusculas-nombres-archivo.md).

| Tipo | Patrón | Ejemplos | Guardián |
| --- | --- | --- | --- |
| Formateador (cliente) | `f<Qué>`, en `utils/format<Tema>.js`. Sufijo `Text` si recibe el valor como texto del servidor (importes, DEC-024) | `fDate`, `fDateTime`, `fMoneyText`, `fNumber` | ✅ |
| Hook | `use<Algo>`, un hook por archivo con el mismo nombre, en `hooks/` | `useServerList`, `useCanDo` | ✅ |
| Componente compartido | Sustantivo genérico en PascalCase, sin el nombre de un módulo; archivo `.jsx` con el mismo nombre | `DataTable`, `BaseDialog`, `StatusChip` | ✅ |
| Regla de validación (servidor) | `<qué>Rule`, o `<qué>Rules` si devuelve varias | `emailRule`, `statusRule`, `paginationRules` | ✅ |
| Pregunta verdadero/falso | `is<Algo>` / `has<Algo>` | `isNewRecord`, `isUniqueViolation`, `hasEffectivePermission` | ✅ en reglas de validación |
| Filtro de listado (servidor) | `<tipo>Filter` | `containsFilter`, `dateRangeFilter` | — |
| Constante | `MAYÚSCULAS_CON_GUION_BAJO` | `MAX_ROWS`, `STATUS_LABELS` | — |
| Archivo compartido del servidor | `<tema>.<capa>.js`, con la capa de su carpeta: `.utils`, `.service`, `.middleware`, `.constants` | `pagination.utils.js`, `audit.service.js` | ✅ |
| Función de API (cliente) | `<acción><X>API`, en `api/requests/<módulo>Api.js` | `saveProfileAPI` | — ([CRUD_STANDARD](standards/CRUD_STANDARD.md), "Nombres") |

**Excepciones heredadas.** `requiredText`, `optionalText`, `requiredId`, `queryId` y `saveId` son reglas de validación anteriores al patrón `<qué>Rule`. Se conservan para no romper los módulos que las usan, están listadas en el guardián y **no se toman como modelo**: una regla nueva termina en `Rule`.

Un nombre que no encaja en ningún patrón se propone al planificar (ficha) y, si es un tipo nuevo, se agrega a esta tabla.

## Servidor

### Transacciones, idempotencia y bitácora

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `newId`, `isId` | `common/utils/id.utils.js` | Id de una fila nueva (UUID v7, [ADR-0014](adr/0014-domainIds.md)) y validación de formato. Todo `create` de una tabla de datos lleva `<pre>_id: newId()` | `tx.tbl_x.create({ data: { x_id: newId(), … } })` |
| `withTransaction` | `common/services/transaction.service.js` | Transacción sin bloqueo previo (crear) | `withTransaction(async (tx) => { … }, { idempotent: true })` |
| `withLockedTransaction` | `common/services/transaction.service.js` | Transacción sobre registros existentes: bloquea primero, en orden fijo | `withLockedTransaction({ PERFIL: proId }, async (tx, locked) => { … })` |
| `LOCK_ORDER`, `LOCKABLE`, `LOCK_WAIT_TIMEOUT_SECONDS` | `common/services/transaction.service.js` | Orden de bloqueo y tablas bloqueables. Una entidad nueva que se bloquea se agrega en los dos | Solo se editan al agregar una entidad bloqueable ([DEC-012](decisiones/DEC-012-transacciones-bloqueos.md)) |
| `runIdempotent` | `common/services/idempotency.service.js` | Creación o transición idempotente por `Idempotency-Key` | Ver `security/profiles/profiles.service.js` (`saveProfile`) |
| `IDEMPOTENCY_HEADER`, `payloadHash` | `common/services/idempotency.service.js` | Nombre del encabezado y huella del contenido | `req.get(IDEMPOTENCY_HEADER)` |
| `writeAudit` | `common/services/audit.service.js` | Fila de bitácora dentro de la transacción | `await writeAudit(tx, { ...auditContext(req), entity, entityId, operation, changes })` |
| `writeAuditEvent` | `common/services/audit.service.js` | Evento sin cambio de datos (login fallido) | `await writeAuditEvent({ ...anonymousContext(ip), … })` |
| `auditContext`, `anonymousContext` | `common/services/audit.service.js` | Autor, clínica de la sesión (`cliId`, alcance de datos de [ADR-0005](adr/0005-clinicSettings.md)), IP e id de operación desde la petición | `auditContext(req)` |
| `diffFields` | `common/services/audit.service.js` | Cambios campo a campo para la bitácora (oculta los sensibles) | `diffFields(before, after, ["pro_name", "pro_description"])` |
| `AUDIT_ENTITIES`, `AUDIT_OPERATIONS`, `SENSITIVE_FIELDS` | `common/services/audit.service.js` | Catálogos de la bitácora. Una entidad nueva se agrega a `AUDIT_ENTITIES` | `AUDIT_OPERATIONS.CREATE` |
| `describeChanges`, `AUDIT_FIELD_KINDS`, `UNAVAILABLE_TEXT` | `common/services/auditDisplay.service.js` | Cambios de la bitácora para una pantalla: junto a cada valor, el texto que lee una persona (nombre de mascota, veterinario, vacuna, lote o consulta, dentro de la clínica de la sesión; "(no disponible)" si no existe) y el tipo de las fechas (`date`, `datetime`). La bitácora no cambia. Un campo de id nuevo que se muestre se agrega a `AUDIT_FIELD_KINDS` y a sus resolvedores | `await describeChanges(changes.map(c => ({ field, oldValue, newValue })), ctx)`; en el cliente, `oldText`/`newText` o la fecha formateada según `kind` (ver `clinicalRecordTerms.js`) |

### Catálogos (DEC-020)

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `defineMaster`, `createMasterService` | `common/services/master.service.js` | Declarar un catálogo y obtener su service (listar, consultar, selector, guardar, cambiar estado, eliminar) con bloqueo, idempotencia, unicidad, dependientes y alcance de clínica | Ver `admin/breeds/breeds.service.js` |
| `masterMessages` | `common/services/master.service.js` | Mensajes con género del catálogo ("Especie creada.") | Los usa `createMasterService` |
| `createMasterRouter`, `createMasterControllers` | `common/utils/masterRouter.utils.js` | Las seis rutas estándar del catálogo con su pipeline | `export default createMasterRouter(service);` |
| `createMasterSchemas` | `common/utils/masterValidation.utils.js` | Validación de las seis rutas desde la config | Los usa `createMasterRouter` |

### Fechas, documentos y teléfonos

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `isDateOnly`, `dateOnlyToDate`, `toDateOnly`, `todayInTimezone`, `addDaysToDateOnly` | `common/utils/date.utils.js` | Fechas sin hora ("AAAA-MM-DD") contra columnas `DATE`, el "hoy" de una zona horaria y sumar días a una fecha | `body("birthDate").custom(isDateOnly)`; `toDateOnly(row.pet_birth_date)`; `addDaysToDateOnly("2026-12-19", 21)` |
| `zonedParts`, `zonedToUtc` | `common/utils/date.utils.js` | Un instante en la hora local de una zona IANA (fecha, minutos desde la medianoche y día de la semana ISO, 1 = lunes) y la vuelta a UTC, también con cambio de hora. Para horarios de atención y horas libres ([ADR-0019](adr/0019-schedules.md)) | `zonedParts(apt.apt_start, "America/Bogota")` → `{ date, minutes, weekday }`; `zonedToUtc("2026-12-28", 8 * 60, tz)` |
| `colombianHolidays`, `colombianHolidayOn`, `isColombianHoliday`, `easterSunday` | `common/utils/colombianHolidays.utils.js` | Los 18 festivos de Colombia de un año, calculados (Ley 51 de 1983 y la Pascua), sin tabla ([ADR-0019](adr/0019-schedules.md), decisión 3) | `colombianHolidayOn("2026-12-25")` → `{ date, name: "Navidad" }`; `colombianHolidays(2027)` |
| `clinicToday` | `common/services/clinicCalendar.service.js` | "Hoy" de la clínica de la sesión en su zona horaria (ADR-0005) | `const today = await clinicToday(ctx.cliId, tx)`; una fecha futura se compara como texto: `birthDate > today` |
| `nitCheckDigit`, `isValidNit` | `common/utils/taxId.utils.js` | NIT colombiano con dígito de verificación | `body("taxId").custom(isValidNit)` |
| `isValidPhone`, `normalizeMobile`, `isValidMobile` | `common/utils/phone.utils.js` | Teléfono fijo y móvil en E.164 (un celular colombiano de 10 dígitos recibe +57) | `body("mobile").customSanitizer(normalizeMobile).custom(isValidMobile)` |

### Documentos PDF (ADR-0012)

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `renderPrescriptionPdf` | `common/services/pdf.service.js` | Fórmula médica en PDF con `pdfkit`: solo presenta lo que el módulo arma (sin BD ni cálculos) y devuelve el `Buffer`. El carnet de vacunas ya está aquí (`renderVaccinationCardPdf`); `export.service.js` (DEC-027) se suma con la misma forma | `const buffer = await renderPrescriptionPdf({ clinic, number, owner, pet, items, vet, signature, timezone })`; el controller responde `application/pdf` |
| `renderReceiptPdf` | `common/services/pdf.service.js` | Recibo de caja (o soporte de la factura con su CUFE) de una venta pagada ([ADR-0017](adr/0017-billing.md)) | `renderReceiptPdf({ clinic, timezone, number, title, paidAt, buyer, pet, lines, subtotal, vatTotal, total, payments, change, notes, cashierName, cufe })` en `billing/sales` |
| `renderCashClosePdf` | `common/services/pdf.service.js` | Cierre (o corte parcial) de un turno de caja con el arqueo | `renderCashClosePdf({ clinic, timezone, session })` en `billing/cashSessions` |
| `renderVaccinationCardPdf` | `common/services/pdf.service.js` | Carnet de vacunas y desparasitación ([ADR-0011](adr/0011-vaccinations.md), decisión 6): clínica, mascota (con `photo` opcional, un `Buffer` PNG o JPEG), propietario con nombre y teléfono, y dos tablas que repiten su encabezado en cada página ("Sin registros" si están vacías); pie con "Generado el … por …" y el número de página. Las fechas sin hora llegan como `"AAAA-MM-DD"` | `renderVaccinationCardPdf({ clinic, timezone, generatedAt, generatedBy, pet, owner, photo, vaccinations, dewormings })` en `clinical/vaccinations` |

### Archivos subidos (ADR-0020, DEC-049)

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `uploadSingleFile` | `common/middlewares/upload.middleware.js` | Un archivo en `multipart/form-data` (campo `file`) con `multer` en memoria; corta por tamaño (413 con `sizeMessage`), más de un archivo u otro campo → 400. No decide el tipo: lo reconoce el service por el contenido | En la ruta, después de `verifyToken` y `requirePermission`: `uploadSingleFile({ maxBytes, sizeMessage }), sanitizeInput, schema, validate, controller`; el archivo queda en `req.file.buffer` |
| `buildStorageKey` | `common/services/fileStorage.service.js` | Clave interna `<cli_id>/<año>/<mes>/<id>` generada por el servidor, sin nada del usuario | `const key = buildStorageKey({ cliId: ctx.cliId, attId })`; se guarda en la fila |
| `saveFile`, `deleteFile` | `common/services/fileStorage.service.js` | Guardar (temporal en la misma carpeta y renombre) y borrar (sin error si no estaba) dentro de `FILES_DIR`; una clave con `..`, absoluta o con otros caracteres se rechaza | Archivo antes de la transacción de la fila y `deleteFile(key)` si la transacción falla (ADR-0020, decisión 6) |
| `fileExists`, `readFileStream`, `readStoredFile` | `common/services/fileStorage.service.js` | Saber si está, leerlo como flujo (para responder) o completo en memoria (`null` si falta; para un PDF) | `if (!(await fileExists(key))) …; readFileStream(key).pipe(res)` · `const buffer = await readStoredFile(key)` |
| `listStoredFiles` | `common/services/fileStorage.service.js` | Archivos guardados antes de una fecha (y borra los temporales viejos), para la limpieza de huérfanos | `const { files } = await listStoredFiles({ olderThan })` en `cron/jobs/attachmentsCleanup.job.js` |

### Dinero e impuestos (DEC-024, ADR-0017)

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `toMoney`, `roundMoney`, `moneyText`, `optionalMoneyText` | `common/utils/money.utils.js` | Importes como `Prisma.Decimal` con el único redondeo del proyecto (2 decimales, mitad hacia arriba). Ningún importe pasa por `Number` | `moneyText(row.sal_total)` → `"12345.00"` |
| `isMoneyText`, `isOptionalMoneyText` | `common/utils/money.utils.js` | Validar un importe en texto (no negativo, hasta 2 decimales; acepta coma decimal) | `body("amount").custom(isMoneyText)` |
| `sumMoney`, `multiplyMoney`, `percentOf`, `proportionalMoney`, `moneyGte`, `moneyGt`, `moneyLt` | `common/utils/money.utils.js` | Sumar, cantidad × precio, porcentaje, parte proporcional y comparar, siempre con Decimal | `sumMoney(lines.map((l) => l.total))` |
| `VAT_RATES`, `VAT_TREATMENTS`, `VAT_DEFAULT`, `vatRateOf`, `splitGross` | `common/utils/money.utils.js` | Tratamientos de IVA (19 %, 5 %, exento, excluido), la tarifa según si la clínica es responsable, y separar base e IVA de un precio con IVA incluido | `splitGross("11900", vatRateOf("IVA_19", true))` → base 10000, IVA 1900 |
| `encryptSecret`, `decryptSecret`, `hasSecretsKey`, `SecretsKeyError`, `BILLING_KEY`, `MESSAGING_KEY` | `common/utils/secrets.utils.js` | Cifrar en la BD un secreto de una integración (AES-256-GCM); la llave por defecto es `BILLING_SECRETS_KEY` y los recordatorios usan `MESSAGING_SECRETS_KEY`; nunca sale descifrado al cliente | `bst_credentials_enc: encryptSecret(JSON.stringify(credentials))` · `encryptSecret(text, MESSAGING_KEY)` |

### Varias clínicas (ADR-0015)

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `CLINIC_SCOPED_MODELS`, `clinicScopeExtension`, `applyClinicScope`, `ClinicScopeError` | `common/services/clinicScope.service.js` | Alcance de clínica central: la extensión de Prisma suma `cli_id` del contexto a toda consulta de un modelo con `cli_id` y falla cerrado sin contexto. Un modelo nuevo con `cli_id` se agrega a la lista ([DEC-045](decisiones/DEC-045-alcance-clinica-central.md)) | Ya montada en `configs/prismaClient.js`; un módulo no la llama |
| `runInClinicScope`, `currentClinicId` | `common/services/clinicScope.service.js` | Abrir el contexto con la clínica de la sesión (lo hace `verifyToken`) y leerla | Un proceso sin petición (cron, cola): `runInClinicScope(cliId, () => trabajo())` |
| `runWithoutClinicScope` | `common/services/clinicScope.service.js` | Correr fuera del alcance: solo el área `platform`, el login y el arranque (guardián) | `runWithoutClinicScope(async () => { … })` en `platform/clinics/clinics.service.js` |
| `requirePlatform` | `common/middlewares/requirePlatform.middleware.js` | El área `platform` solo responde a sesiones de la clínica Plataforma (404 para las demás) | `routes.post("/x", verifyToken, requirePlatform, requirePermission(P.view), …)` |
| `MUST_CHANGE_PASSWORD` | `common/middlewares/requirePermission.middleware.js` | Mensaje del 403 mientras el usuario tiene contraseña temporal | Lo usa `requirePermission` |
| `PLATFORM_CLINIC_ID`, `PLATFORM_PROFILE_ID`, `BASE_PROFILE_KEYS` | `common/constants/platform.constants.js` | Clínica y perfil reservados de la plataforma; claves de los perfiles base (`pro_base_key`) | `if (ctx.cliId === PLATFORM_CLINIC_ID) …` |
| `PLATFORM_ONLY_PERMISSION_IDS`, `isPlatformOnlyPermission`, `clinicAdminPermissionIds`, `PLATFORM_PROFILE_PERMISSION_IDS` | `common/constants/platform.constants.js` | Qué permisos son solo de la plataforma, cuáles recibe el Administrador de una clínica y cuáles el de la plataforma | Semilla, alta de clínicas y asignación de permisos |
| `BASE_CLINIC_PROFILES`, `ADMIN_PROFILE_NAME`, `ADMIN_PROFILE_DESCRIPTION`, `BASE_VACCINES` | `common/constants/platform.constants.js` | Perfiles base y vacunas con que arranca cada clínica nueva | `platform/clinics/clinics.service.js` (`createClinic`) y `prisma/seed.js` |

### Permisos

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `requirePermission` | `common/middlewares/requirePermission.middleware.js` | Exige el permiso en la ruta | `routes.post("/save", verifyToken, requirePermission(PERMISSIONS.security.profiles.create), …)` |
| `PERMISSIONS`, `flattenPermissions` | `common/constants/permissions.constants.js` | Catálogo único de permisos (`per_id`) | `PERMISSIONS.security.users.view` |
| `hasEffectivePermission`, `getEffectivePermissionIds`, `combineEffective` | `common/services/effectivePermissions.service.js` | Permiso efectivo (perfil ∪ concedidos − negados) cuando la regla depende del permiso dentro del service | `await hasEffectivePermission(req.user, [perId])` |

### Rutas y validación

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `verifyToken` | `common/middlewares/authjwt.middleware.js` | Sesión válida; deja `req.user` | Primer middleware de toda ruta de negocio |
| `validate` | `common/middlewares/validate.middleware.js` | Corta con 400 si una regla falla | `…schema, validate, controller` ([ENDPOINT_STANDARD](standards/ENDPOINT_STANDARD.md)) |
| `paginationRules` | `common/utils/validation.utils.js` | Reglas de página, orden y estado de un listado | `[...paginationRules(), optionalText("filters.name", "Nombre")]` |
| `requiredId`, `queryId`, `saveId`, `isNewRecord`, `optionalIdRule` | `common/utils/validation.utils.js` | Ids UUID en params, query o body ([ADR-0014](adr/0014-domainIds.md)); crear (id ausente) vs editar; id opcional de un filtro o selector | `requiredId(param, "proId", "Perfil")` · `isNewRecord(req.body.proId)` · `optionalIdRule(body, "proId", "El perfil")` |
| `requiredText`, `optionalText` | `common/utils/validation.utils.js` | Texto con largo máximo y mensaje en español | `requiredText("proName", "Nombre", 100)` |
| `emailRule`, `passwordRule`, `statusRule`, `idArrayRule` | `common/utils/validation.utils.js` | Correo, contraseña nueva, estado, lista de ids enteros de un catálogo fijo (`per_id`) | `statusRule("staId")` |
| `idempotencyKeyRule` | `common/utils/validation.utils.js` | Encabezado `Idempotency-Key` obligatorio al crear | `idempotencyKeyRule(isCreate)` |
| `sanitizeInput`, `httpLogger`, `apiRateLimit`, `authRateLimit`, `isAnonymousRefresh`, `createErrorMiddleware` | `common/middlewares/` | Montados una vez en `app.js` (`authRateLimit` en las rutas de `auth`; no cuenta la renovación sin cookie al abrir la app) | No se usan en otros módulos, salvo `sanitizeInput` otra vez después de `uploadSingleFile` (el cuerpo multipart llega después del global) |

### Listados

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `paginate` | `common/utils/pagination.utils.js` | Listado paginado con tope de 100 | `paginate(prisma.tbl_x, { where, select, orderBy }, req.body)` → `{ results, total, page, limit, totalPages }` |
| `MAX_ROWS`, `resolvePagination` | `common/utils/pagination.utils.js` | Tope y normalización de página | Los usa `paginate` |
| `containsFilter`, `idFilter`, `dateRangeFilter`, `filtersWhere` | `common/utils/pagination.utils.js` | Filtros por campo unidos en `AND` | `filtersWhere(base, [containsFilter("pro_name", f.name), idFilter("pro_id", f.id)])` |
| `resolveOrderBy` | `common/utils/pagination.utils.js` | Orden desde lista blanca (nunca el campo crudo) | `resolveOrderBy({ name: (d) => ({ pro_name: d }) }, sortField, sortOrder, fallback)` |
| `amountFilter`, `amountRanges`, `amountFilterRule` | `common/utils/pagination.utils.js`, `common/utils/validation.utils.js` | Filtro de un importe por lo que se escribe: encuentra los que empiezan por eso ([DEC-051](decisiones/DEC-051-filtros-en-encabezado.md)) | `amountFilterRule("total", "Total")` · `filtersWhere(base, [amountFilter("x_total", f.total)])` |
| `countBy`, `facetOptions`, `withoutFilters` | `common/utils/facets.utils.js` | Opciones de un desplegable de filtro según los datos, con conteo ([DEC-050](decisiones/DEC-050-opciones-filtros-segun-datos.md)) | `facetOptions(await countBy(prisma.tbl_x, listWhere(withoutFilters(f, ["catId"])), "cat_id"), (id) => names.get(id), f.catId)` |
| `countByStatus` | `common/utils/pagination.utils.js` | Conteos de las pestañas por estado | `countByStatus(prisma.tbl_x, whereSinEstado)` |
| `USER_NAME_SELECT`, `userFullName` | `common/utils/user.utils.js` | Autor por nombre en listados (nunca un id) | `select: { creator: USER_NAME_SELECT }` · `userFullName(row.creator)` |

### Estados, errores y duplicados

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `STATUS`, `STATUS_IDS`, `ACTIVE_STATUS`, `INACTIVE_STATUS`, `DELETED_STATUS`, `EDITABLE_STATUS_VALUES`, `STATUS_NAMES` | `common/constants/status.constants.js` | Estados por clave, nunca el número | `where: { sta_id: { not: DELETED_STATUS } }` |
| `diffStatusCatalog` | `common/constants/status.constants.js` | Verificación del catálogo al arrancar | Solo `server.js` |
| `httpError`, `notFound` | `common/utils/httpError.utils.js` | Error con estado y mensaje para el usuario | `throw httpError(409, "El perfil está en uso.")` · `throw notFound("No se encontró el perfil.")` |
| `isUniqueViolation`, `isForeignKeyViolation`, `isDeadlock`, `isLockWaitTimeout`, `isRecordNotFound`, `isConnectionError`, `uniqueConstraintName` | `common/utils/dbErrors.utils.js` | Reconocer errores de BD con su forma real | `if (isUniqueViolation(err)) …` (casi siempre lo resuelve `error.middleware`) |
| `defineUniques` | `common/constants/uniqueConstraints.constants.js` | Declarar los `UNIQUE` de un módulo | `<módulo>.uniques.js` ([DEC-036](decisiones/DEC-036-mensajes-duplicado-unique.md)) |
| `CORE_UNIQUES`, `mergeUniques`, `duplicateMessageFor`, `GENERIC_DUPLICATE_MESSAGE` | `common/constants/uniqueConstraints.constants.js` | Reunión de los `UNIQUE` y mensaje del 409 | Solo `modules/main.uniques.js` y `error.middleware` |

## Cliente

### Llamadas al servidor y avisos

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `httpCliente` | `api/services/httpCliente.js` | Única instancia de axios (renueva la sesión, reintenta 503) | Solo dentro de `api/requests/<módulo>Api.js`: `` httpCliente.post(`${BASE}/save_profile`, params, idempotencyConfig(key)) `` (ver `api/requests/profilesApi.js`) |
| `refreshSession`, `SESSION_EXPIRED_EVENT` | `api/services/httpCliente.js` | Renovación de sesión y aviso de sesión vencida | Los usan `httpCliente` y `AuthContext` |
| `newIdempotencyKey`, `idempotencyConfig`, `IDEMPOTENCY_HEADER` | `utils/idempotency.js` | Clave al **abrir** un formulario de creación | Al abrir para crear: `idempotencyKey.current = newIdempotencyKey()`; al editar, `null` (ver `views/security/profiles/components/ProfileDialog.jsx`) |
| `registerPwa`, `PWA_ENABLED` | `services/pwa.js` | PWA opcional: registra el service worker y avisa cuando hay versión nueva ([DEC-039](decisiones/DEC-039-pwa-opcional.md)) | Ya se llama en `main.jsx`; un módulo no lo usa. `PWA_ENABLED` dice si está activa |
| `showSuccess`, `showError`, `apiErrorMessage` | `services/ToastService.js` | Avisos al usuario; todo `catch` termina en `showError` | `showError(apiErrorMessage(err, 'No se pudo guardar.'))` |
| `createMasterApi` | `api/services/masterApi.js` | Las seis llamadas de un catálogo, contraparte de `createMasterRouter` ([DEC-021](decisiones/DEC-021-vista-maestro-cliente.md)) | `export const breedsApi = createMasterApi('/admin/breeds', { entity: 'breed', plural: 'breeds', idField: 'breId' })` |

### Hooks

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `useServerList` | `hooks/useServerList.js` | Estado de un listado paginado en el servidor | `const list = useServerList(paginationXAPI, { filters: filters.applied, defaultSort: 'name' })` |
| `useListFilters` | `hooks/useListFilters.js` | Filtros con espera de 300 ms; en el teléfono se aplican con "Filtrar" | `const filters = useListFilters()` |
| `useFilterOptions` | `hooks/useFilterOptions.js` | Opciones de los filtros con `facet: true`, desde el servidor | `useFilterOptions({ request, fields, params: { ...filters.draft, staId: list.staId }, loading: list.loading })` |
| `useLazyDialog` | `hooks/useLazyDialog.js` | Diálogo que se monta la primera vez que se abre | `const dialog = useLazyDialog(); dialog.openNew({ name })` · `{dialog.mounted && <XDialog ref={dialog.ref} />}` |
| `useDateDraft` | `hooks/useDateDraft.js` | Conserva la fecha a medio escribir en un calendario | Solo para crear otro campo de fecha compartido |
| `useLogout` | `hooks/useLogout.js` | Cerrar sesión y volver al login | `const logout = useLogout()` |
| `useCanDo`, `permissionId` | `hooks/useCanDo.js` | Mostrar u ocultar acciones según permiso | `const canDo = useCanDo(); canDo('security.users.create')` |
| `useConfirm` | `hooks/useConfirm.js` | Confirmación antes de una acción destructiva | `const confirm = useConfirm(); if (await confirm({ title, confirmText, tone })) …`; en tablas, mejor `confirm` de `TableActions` |
| `useAuth` | `hooks/useAuth.js` | Usuario y sesión actuales | `const { user, logout } = useAuth()` |
| `useAuthorizedFile` | `hooks/useAuthorizedFile.js` | Archivo que la API sirve solo con la sesión (adjuntos, foto de la mascota; [ADR-0020](adr/0020-attachments.md), decisión 10): lo pide como Blob y da una URL `blob:` que revoca al cambiar o desmontar; `enabled: false` espera (cargar al verse) | `const { url, loading, error } = useAuthorizedFile(attId, (id) => getAttachmentFileAPI(id), { enabled: seen })`; `fetchFile` devuelve la respuesta de la API |
| `usePolling` | `hooks/usePolling.js` | Refresco periódico sin tiempo real ([ADR-0023](adr/0023-conversations.md), decisión 9): llama cada `intervalMs` con la pestaña a la vista, se detiene al ocultarla o al desmontar, y al volver llama enseguida y retoma. No hace la primera carga (la hace el efecto de la pantalla) | `useEffect(() => { load(); }, [load]); usePolling(load, 30_000)`; ver `views/clinical/conversations/ConversationsPage.jsx` |

### Componentes

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `MainCard` | `ui-component/cards/MainCard.jsx` | Contenedor de página (uno por página). `hideTitleOnMobile`: en el teléfono el título va en el header ([DEC-054](decisiones/DEC-054-titulo-sin-migas.md)) | `<MainCard title="Perfiles" icon={…} actions={…} hideTitleOnMobile>` |
| `SubCard` | `ui-component/cards/SubCard.jsx` | Bloque dentro de una página o diálogo | `<SubCard title="Datos">` |
| `DataTable` | `ui-component/extended/DataTable.jsx` | Tabla paginada y ordenada en el servidor, con filtros en el encabezado; en el teléfono, tarjetas con el papel de cada columna (`mobile`) y semáforo (`signal`); `renderExpanded` para el detalle | Ver `views/security/profiles/ProfilePage.jsx` (`columns` estables) |
| `TableActions` | `ui-component/extended/TableActions.jsx` | Acciones por fila (botones o menú ⋮, con `confirm`) | `actions={[{ label, icon, tone, onClick, confirm }]}` |
| `StatusTabs` | `ui-component/extended/StatusTabs.jsx` | Pestañas por estado con conteo; `labels` cambia los nombres ("Activas", "Suspendidas"); un workflow pasa sus estados en `tabs` | `<StatusTabs value={list.staId} onChange={list.setStaId} counts={list.statusCounts} />` |
| `StatusChip` | `ui-component/extended/StatusChip.jsx` | Estado de un registro con color y texto | `<StatusChip staId={row.staId} />` |
| `FilterButton`, `FilterSheet` | `ui-component/extended/` | Filtros en el teléfono: botón con contador y panel desde abajo ([DEC-051](decisiones/DEC-051-filtros-en-encabezado.md)) | `<FilterButton fields={FILTER_FIELDS} filters={filters} />` |
| `FilterRow`, `FilterControl` | `ui-component/extended/` | Filtros en el encabezado de la tabla. Los usa `DataTable` | `<DataTable filterFields={FILTER_FIELDS} filters={filters} …>` |
| `ExportButton` | `ui-component/extended/ExportButton.jsx` | Exportar un listado a Excel o PDF ([DEC-027](decisiones/DEC-027-reportes-listados.md)); el servidor genera el archivo | `<ExportButton request={exportXAPI} params={params} fileName="clientes" />` |
| `OfflineNotice` | `ui-component/extended/OfflineNotice.jsx` | Aviso sin conexión | Ya está en `MainLayout` |
| `BaseDialog` | `ui-component/extended/BaseDialog.jsx` | Diálogo de edición (no se cierra con clic afuera); `closable={false}` quita cerrar y cancelar (cambio de contraseña obligatorio) | `<BaseDialog open title onClose onSubmit saving>` |
| `GenericFormSection` | `ui-component/extended/GenericFormSection.jsx` | Campos de formulario declarados en un arreglo (react-hook-form); `type`: text, email, password, textarea, select o time (HH:MM en pasos de 5 minutos) | `<GenericFormSection fields={[{ name, label, type, rules, grid }]} />` |
| `LastModifiedCell` | `ui-component/extended/LastModifiedCell.jsx` | Columna "Última modificación" (autor y fecha) | `<LastModifiedCell name={row.updatedByName} date={row.updatedAt} />` |
| `PermissionsTree`, `collectPermissionIds` | `ui-component/extended/` | Árbol de permisos con selección | Ver `views/security/profiles/components/ProfilePermissionsDialog.jsx` |
| `Loadable`, `Loader` | `ui-component/extended/` | Carga diferida de rutas e indicador de carga | `const XPage = Loadable(lazy(() => import('views/…')))` |
| `MasterPage`, `MasterDialog` | `ui-component/extended/` | Pantalla de catálogo declarada: filtros, pestañas por estado, acciones según permiso y diálogo de crear y editar ([DEC-021](decisiones/DEC-021-vista-maestro-cliente.md)) | Ver `views/admin/breeds/BreedsPage.jsx`; `MasterDialog` lo monta `MasterPage`. Con `dialog` (diálogo propio con `newItem` / `editItem`) y `extraActions(row, reload)`, un registro que no es catálogo comparte el listado: ver `views/clinical/pets/PetsPage.jsx`. `signal`, `exportRequest` y `filterOptionsRequest` son opcionales |

### Campos de formulario

Todos van dentro de un `FormProvider` de react-hook-form, reciben `name`, `label` y `rules` (mensajes en español), muestran el error de la regla y ocupan el ancho de su columna (en el teléfono, una columna). Valores de ejemplo y cómo se ven: página de muestra `/dev/components` (solo con `npm run dev`).

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `TextInput` | `ui-component/forms/TextInput.jsx` | Texto, correo, contraseña (con botón para mostrarla) y área de texto; con `maxLength` limita y muestra el contador | `<TextInput name="proName" label="Nombre" maxLength={100} rules={{ required: 'El nombre es obligatorio.' }} />` |
| `NumberField` | `ui-component/forms/NumberField.jsx` | Cantidad entera (unidades, días, cuotas). Guarda `Number` entero o `null` | `<NumberField name="days" label="Días" min={0} max={365} />` |
| `MoneyField` | `ui-component/forms/MoneyField.jsx` | Importe (DEC-024): se escribe "1.234,5" y el formulario guarda el **texto** `"1234.50"` | `<MoneyField name="amount" label="Valor" rules={{ required: '…' }} />` |
| `PercentField` | `ui-component/forms/PercentField.jsx` | Porcentaje con dos decimales, entre 0 y `max` (100). Guarda texto (`"12.50"`) | `<PercentField name="rate" label="Tasa" />` |
| `DecimalField` | `ui-component/forms/DecimalField.jsx` | Base de `MoneyField` y `PercentField` (escala, formato, mensaje). Una pantalla usa los dos de arriba | Solo para crear otro campo decimal compartido |
| `MeasureField` | `ui-component/forms/MeasureField.jsx` | Medida con unidad (peso, temperatura): se escribe con coma y guarda el texto canónico ("12.500"); los rangos los valida el servidor | `<MeasureField name="weightKg" label="Peso" unit="kg" scale={3} />` |
| `SearchSelect` | `ui-component/forms/SearchSelect.jsx` | Elegir de una lista **siempre con buscador** (sin tildes ni mayúsculas). Guarda el `value` (o la lista con `multiple`). Con `loadOptions(texto)` busca en el servidor | `<SearchSelect name="proId" label="Perfil" options={[{ value, label }]} />` · `loadOptions={(q) => searchAPI(q).then(r => r.data)}` |
| `CreatableSelect` | `ui-component/forms/CreatableSelect.jsx` | `SearchSelect` de un catálogo con "+" para crear lo que falta ([DEC-052](decisiones/DEC-052-crear-desde-desplegable.md)) | `<CreatableSelect catalog={BRANDS} name="brandId" label="Marca" options={brands} onCreated={add} />` |
| `WithCreateButton` | `ui-component/forms/WithCreateButton.jsx` | El "+" al lado de cualquier desplegable | `<WithCreateButton label="Nuevo cliente" onCreate={open} hidden={!canCreate}><SearchSelect … /></WithCreateButton>` |
| `IntervalField` | `ui-component/forms/IntervalField.jsx` | Cada cuánto se repite algo, en meses. Guarda texto (`"6"`) o `''` | `<IntervalField name="months" label="Se repite" emptyLabel="No se repite" />` |
| `CheckboxField` | `ui-component/forms/CheckboxField.jsx` | Marcar o aceptar algo dentro de un formulario. Guarda `true`/`false` | `<CheckboxField name="accepts" label="Acepto los términos" />` |
| `SwitchField` | `ui-component/forms/SwitchField.jsx` | Activar/desactivar una opción; la etiqueta dice qué se activa | `<SwitchField name="notify" label="Enviar avisos por correo" />` |
| `RadioGroupField` | `ui-component/forms/RadioGroupField.jsx` | Una entre 2–5 opciones visibles a la vez (más → `SearchSelect`). Guarda el `value` con su tipo | `<RadioGroupField name="priority" label="Prioridad" options={[…]} />` |
| `DateField` | `ui-component/forms/DateField.jsx` | Fecha sin hora; guarda `"AAAA-MM-DD"` (sin desfase de zona). Calendario en español | `<DateField name="dueDate" label="Vencimiento" minDate="2026-01-01" />` |
| `DateTimeField` | `ui-component/forms/DateTimeField.jsx` | Fecha y hora local; guarda el ISO en UTC (DEC-009) | `<DateTimeField name="meetingAt" label="Reunión" disablePast />` |
| `DateRangeField` | `ui-component/forms/DateRangeField.jsx` | Rango controlado `{ from, to }` (fuera de react-hook-form) para filtros; "Hasta" no puede ser anterior a "Desde". En un listado, el rango son dos filtros `date` | `<DateRangeField value={range} onChange={setRange} />` |
| `FormSection` | `ui-component/forms/FormSection.jsx` | Sección de un formulario con título y, si es colección, el botón "Agregar …" en el encabezado (sin `onAdd`, no aparece). Los hijos van en `Grid` | `<FormSection title="Cuotas" onAdd={canAdd ? add : undefined} addLabel="Agregar cuota"><Grid size={{ xs: 12, md: 6 }}>…</Grid></FormSection>` |
| `EditableList` | `ui-component/forms/EditableList.jsx` | Colección de filas cortas dentro de un registro (teléfonos, ítems): se agregan y quitan en la misma pantalla y se guardan **con el padre**, en la misma petición (el servidor sincroniza por diferencia: con id se actualiza, sin id se crea, la que falta se elimina). En el teléfono, una tarjeta por fila; desde md, tabla. Sin permiso: `canAdd`/`canRemove` en `false`. `min`, `max`, `footer` | `<EditableList name="items" title="Ítems" rowLabel="Ítem" addLabel="Agregar ítem" columns={ITEM_COLUMNS} newRow={() => ({ description: '', amount: '' })} min={1} />` · columna: `{ name: 'amount', label: 'Valor', width: '180px', render: (p) => <MoneyField {...p} /> }` |
| `SearchInput` | `ui-component/forms/SearchInput.jsx` | Búsqueda libre fuera de un formulario (encabezado de un listado): avisa 300 ms después, recortada; la ✕ borra | `<SearchInput onSearch={(text) => filters.setValue('name', text)} />` |
| `FileDropzone`, `ATTACHMENT_TYPES`, `ATTACHMENT_MAX_BYTES` | `ui-component/forms/FileDropzone.jsx` | Subir **un** archivo: arrastrar o elegir (en el celular ofrece la cámara), accesible por teclado, área de 44 px. Valida tipo y tamaño en el cliente con los mensajes del servidor (JPEG, PNG, WebP, PDF; 10 MB por defecto); `prepareFile` transforma antes de medir. Fuera de react-hook-form | `<FileDropzone onFile={setFile} prepareFile={(f) => resizeImage(f)} />`; ver `views/clinical/attachments/components/AttachmentsSection.jsx` |

### Datos, estados e indicadores

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `LabelValue` | `ui-component/display/LabelValue.jsx` | Dato de solo lectura en un detalle (etiqueta arriba, valor abajo); vacío → "—". Importes con `align="right"` | `<LabelValue label="Saldo" value={fMoneyText(row.balance)} align="right" />` |
| `EmptyState` | `ui-component/display/EmptyState.jsx` | Estado vacío: explica por qué y ofrece la acción para salir de ahí | `<EmptyState title="Todavía no hay registros" action={<Button>Crear el primero</Button>} />` |
| `ErrorState` | `ui-component/display/ErrorState.jsx` | Error al cargar una sección **sin datos previos**, con "Reintentar" (si había datos: `showError` y se conservan) | `<ErrorState message={apiErrorMessage(err)} onRetry={reload} />` |
| `AttachmentGallery` | `ui-component/display/AttachmentGallery.jsx` | Galería de adjuntos ([ADR-0020](adr/0020-attachments.md)): miniaturas cargadas al verse (con la sesión), PDF con ícono y nombre, visor de imagen, PDF en pestaña nueva, descargar, anular con motivo (si se pasa `onVoid`), anulados marcados y estado vacío | `<AttachmentGallery items={rows} loadFile={(id, o) => getAttachmentFileAPI(id, o)} onVoid={canVoid ? voidItem : undefined} categoryLabels={CATEGORY_LABELS} />` |
| `Spinner` | `ui-component/display/Spinner.jsx` | Primera carga de una sección, en su lugar ("Cargando…"). La carga de una página entera es `Loader` | `<Spinner center />` · `<Spinner size="small" label="Guardando…" />` |
| `StatCard` | `ui-component/display/StatCard.jsx` | Indicador del inicio: cifra ya formateada, variación con texto y color | `<StatCard title="Recaudo" value={fMoneyText(total)} icon={PaidIcon} trend="up" trendLabel="+8 %" />` |
| `UserAvatar` | `ui-component/display/UserAvatar.jsx` | Iniciales de una persona (o de una mascota), con color fijo por nombre; con `src`, la foto (tamaños `small`, `medium`, `large`, `xlarge`) | `<UserAvatar name={u.name} lastname={u.lastname} showTooltip />` · `<UserAvatar name={pet.name} src={url} size="xlarge" />` (ver `views/clinical/pets/components/PetAvatar.jsx`) |
| `EventCalendar` | `ui-component/calendar/EventCalendar.jsx` | Calendario de eventos (mes, semana, día, agenda; agenda en el teléfono). Colores por clave de paleta. Los eventos vienen del servidor: `onRangeChange` dice qué rango pedir | `<EventCalendar events={[{ id, title, start, end, color: 'success' }]} onSelectEvent={open} onRangeChange={load} />` |
| `ChartCard` | `ui-component/charts/ChartCard.jsx` | Gráfico en tarjeta: `line` (evolución), `bar` (comparar), `donut` (partes de un total). Colores del modo activo; vacío explica por qué | `<ChartCard title="Recaudo" type="line" labels={meses} series={[{ label: '2026', data }]} valueFormatter={fNumber} />` |

### Formatos y constantes

| Nombre | Dónde | Para qué | Cómo se usa |
| --- | --- | --- | --- |
| `fDate`, `fDateTime`, `fDateOnly` | `utils/formatDate.js` | Fechas UTC del servidor en hora local | `fDateTime(row.updatedAt)` |
| `fMoneyText` | `utils/formatNumber.js` | Importe del servidor (texto) → `$ 1.234.567,50`, con BigInt y redondeo medio hacia arriba (DEC-024) | `fMoneyText(row.amount)` · `fMoneyText(x, { symbol: false })` |
| `fPercentText` | `utils/formatNumber.js` | Porcentaje (texto) → `12,5 %` | `fPercentText(row.rate)` |
| `downloadBlob`, `saveBlobResponse`, `blobErrorMessage` | `utils/download.js` | Descargar como archivo un PDF que devuelve la API (`responseType: 'blob'`) y leer el mensaje de error que llega como Blob. `saveBlobResponse` toma el nombre que envía el servidor (lo usa `ExportButton`) | `downloadBlob(data, 'rc-1.pdf')` · `showError(await blobErrorMessage(err, 'No se pudo descargar.'))` |
| `fNumber` | `utils/formatNumber.js` | Entero con separador de miles (cantidades, no dinero) | `fNumber(row.count)` |
| `fTerm` | `utils/formatNumber.js` | Plazo con su unidad, en singular o plural | `fTerm(6, 'month')` → `6 meses` |
| `fFileSize` | `utils/formatNumber.js` | Tamaño en bytes → `820 KB`, `1,5 MB` (base 1024, un decimal). No es dinero | `fFileSize(row.storageBytes)` |
| `resizeImage` | `utils/resizeImage.js` | Reducir una foto en el navegador antes de subirla ([ADR-0020](adr/0020-attachments.md), decisión 5): JPEG con lado mayor de `maxSide` (2.048 por defecto) al 85 %, sin EXIF; un PDF pasa igual y una imagen que el navegador no lee vuelve sin tocar | `const file = await resizeImage(original)` · `resizeImage(original, { maxSide: 800 })` (foto de perfil) |
| `parseDecimalInput`, `decimalInputText`, `sanitizeDecimalTyping` | `utils/decimalInput.js` | Captura de decimales: lo escrito ("1.234,5") ↔ texto canónico ("1234.50"). Los usa `DecimalField` | `parseDecimalInput('1.234,5')` → `"1234.50"` |
| `parseDateOnly`, `toDateOnly`, `todayDateOnly`, `parseDateTime`, `toIsoDateTime` | `utils/dateValue.js` | Conversión entre lo que viaja al servidor y lo que usan los selectores de fecha (DEC-009) | `toDateOnly(date)` → `"2026-09-30"` |
| `normalizeText`, `includesText` | `utils/text.js` | Comparar textos sin tildes ni mayúsculas | `includesText(row.name, query)` |
| `initials` | `utils/initials.js` | Iniciales para avatares | `initials(user.name, user.lastname)` |
| `green`, `yellow`, `red`, `complete`, `quiet`, `statusSignal`, `documentSignal` | `utils/signal.js` | Semáforo de la tarjeta del teléfono ([DEC-053](decisiones/DEC-053-campos-visibles-en-movil.md)) | `<DataTable signal={statusSignal} …>` |
| `STATUS`, `STATUS_LABELS`, `ROWS_PER_PAGE_OPTIONS` | `utils/constants.js` | Estados por clave y opciones de filas por página | `STATUS.ACTIVE` |

## Pendientes

Descritos en los estándares pero **todavía no construidos**. Si un cambio los necesita, se construyen con la forma decidida, en una ficha propia, y pasan a las secciones de arriba.

| Nombre | Para qué | Forma decidida en |
| --- | --- | --- |
| `RouteDialog` | Agregado en modal con ruta propia (DEC-028) | [FRONTEND_STANDARD](standards/FRONTEND_STANDARD.md), "Estado en esta plantilla" |
| `export.service.js` | Reportes Excel y PDF | [DEC-027](decisiones/DEC-027-reportes-listados.md) |
| `SocketProvider`, `SelectSocket` | Tiempo real; selector de catálogo que se refresca solo | [ARCHITECTURE](ARCHITECTURE.md), "Tiempo real" |
