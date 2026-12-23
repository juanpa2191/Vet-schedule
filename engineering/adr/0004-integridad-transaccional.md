# ADR-0004: Integridad transaccional

## Estado

`Aceptado` como **base** de la plantilla. Estándar **no negociable**.

## Contexto

Un monolito Express sobre una sola base MySQL, con operaciones que leen y escriben varias tablas y validan sumas (saldos) sobre muchas filas. Sin una disciplina común aparecen carreras reales: eliminar un registro mientras otra petición lo asigna, dos cambios que se pisan, auditoría con valores viejos, sobregiros de saldos, duplicados por doble clic.

## Problema

Cómo garantizar atomicidad, aislamiento y ausencia de duplicados en todas las escrituras, sin depender de que cada service recuerde cada detalle.

## Decisión

1. **Toda operación de negocio es una única transacción** que incluye sus escrituras, su historial y su auditoría.
2. **Utilidad única** (`common/services/transaction.service.js`): `withTransaction(fn, opts)` y `withLockedTransaction(locks, fn, opts)`. Prohibido `prisma.$transaction` directo, escribir fuera del `tx` y cualquier otro acceso a la BD. Si la operación falla, se revierte y se propaga el error original aunque el rollback falle. Un test de arquitectura lo hace cumplir ([DEC-001](../decisiones/DEC-001-prisma-acceso-unico.md), [DEC-012](../decisiones/DEC-012-transacciones-bloqueos.md)).
3. **Protocolo de bloqueo** en toda operación sobre un registro existente:
   - La raíz del agregado se bloquea con `SELECT … FOR UPDATE` como **primera sentencia**, antes de cualquier lectura.
   - **Orden fijo entre entidades** (`LOCK_ORDER`): las raíces del dominio de la más externa a la más interna (el contenedor antes que lo contenido) → documentos → perfil → usuario → catálogos ([DEC-019](../decisiones/DEC-019-catalogos-orden-bloqueo.md)) → configuración.
   - **Id ascendente** dentro de una entidad. *2026-12-19:* con ids UUID v7, el orden es el del texto ([ADR-0014](0014-domainIds.md), [DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md)).
   - El service **declara** qué bloquear (`withLockedTransaction({ ENTIDAD: ids }, fn)`); la utilidad ordena y bloquea. Toda raíz nueva se registra en `LOCKABLE`; una entidad fuera de `LOCK_ORDER` hace fallar la llamada. *2026-12-23:* `PRODUCTO` y `ENTRADA_INVENTARIO` entran después de `REGISTRO_CLINICO` ([ADR-0016](0016-inventory.md), orden completo en [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)). *2026-12-23:* `TURNO_CAJA` y `VENTA` antes de `PRODUCTO`, `RESOLUCION_FACTURACION` después de `ENTRADA_INVENTARIO`, y los catálogos `SERVICIO` y `MUNICIPIO` al final ([ADR-0017](0017-billing.md)).
4. **`REPEATABLE READ` declarado** en cada transacción. En ese nivel la instantánea se fija en la primera lectura: bloquear antes de leer es lo que hace que las sumas vean lo confirmado por otros. Leer fuera de la transacción y luego bloquear tampoco vale.
5. **Ningún efecto externo dentro de la transacción**: correo, sockets, archivos y llamadas HTTP van después del `COMMIT`.
6. **Los saldos no se actualizan: se validan.** La operación recalcula bajo bloqueo y valida las invariantes; no escribe saldos.
7. **Idempotencia:** creación con `Idempotency-Key` guardada en la entidad creada (`UNIQUE`) con la huella del contenido; transición con precondición de estado bajo bloqueo más la clave en el historial. Misma clave y contenido → mismo resultado; otro contenido u otro autor → 422. La clave se busca antes que cualquier validación de duplicados ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)).
8. **Interbloqueos y esperas:** el interbloqueo se reintenta hasta 2 veces **solo en operaciones idempotentes** (`{ idempotent: true }`) y si persiste responde 409; la espera de bloqueo agotada (3 s) responde 503 y no se reintenta ([DEC-015](../decisiones/DEC-015-reintento-interbloqueo.md)).
9. **Transacciones cortas**: nada costoso con el bloqueo tomado (bcrypt fuera).
10. **Las invariantes se garantizan en el nivel más bajo que las pueda expresar**: restricción de BD cuando es posible; bloqueo y revalidación cuando relacionan sumas de varias filas; conciliación como defensa en todos los casos.
11. **Un proceso de conciliación reporta, sin corregir**, todo incumplimiento de invariantes y toda discrepancia entre valores persistidos derivables y su recálculo.
12. **Catálogo de operaciones críticas:** cada operación de nivel 4 se documenta (en el ADR del dominio) con sus escrituras, bloqueos, validaciones, idempotencia y efectos posteriores.

## Justificación

- **Una transacción local**: no hay colas ni servicios separados que justifiquen sagas; es el mecanismo más simple que da atomicidad.
- **Utilidad central**: errores como "tomar otra conexión si falta el parámetro" funcionan en el caso feliz y no se ven en revisión; la utilidad los hace imposibles por construcción.
- **Bloquear la raíz y no cada saldo**: las invariantes relacionan sumas; bloquear filas existentes no impide insertar una nueva. La raíz es el padre común y serializa exactamente lo necesario.
- **Primera sentencia**: con `REPEATABLE READ`, un bloqueo tardío no protege. Es el detalle que más se omite y que anula toda la protección.
- **Orden fijo**: dos operaciones que bloquean en orden inverso se interbloquean; un orden único lo evita.
- **Validar en vez de actualizar saldos**: un saldo guardado es una copia de una suma que anulaciones, fallos parciales y escrituras sueltas desincronizan.
- **Clave en el cliente**: el servidor no puede distinguir un doble clic de dos registros legítimamente iguales; solo el cliente sabe que ambos envíos vienen del mismo formulario.

## Alternativas consideradas

### Bloqueo optimista con versión

Exige reintentos en cliente y servidor. Descartado como mecanismo general.

### `SERIALIZABLE`

Multiplica los interbloqueos.

### Fijar la espera de bloqueo en la URL de conexión

El adapter vuelve a codificar la URL y rompe la sentencia; se fija por transacción.

### Tabla central de claves de idempotencia

Descartada a favor de la clave en la propia entidad (sin tabla extra ni limpieza).

## Consecuencias

### Positivas

- Sin carreras en lo crítico, sin duplicados por reintentos, auditoría coherente.
- El protocolo no depende de la memoria de cada desarrollador.

### Negativas

- Toda tabla que recibe creaciones lleva dos columnas de idempotencia; toda raíz se registra en `LOCKABLE`.
- Operaciones sobre la misma raíz se serializan.

## Riesgos

- Un bloqueo largo encola peticiones de todo el pool: transacciones cortas.
- Marcar `{ idempotent: true }` una operación que crea o suma: el reintento duplica.

## Impacto técnico

### Backend

`transaction.service.js`, `idempotency.service.js`, `dbErrors.utils.js`, `error.middleware.js`.

### Base de datos

`<pre>_idempotency_key` / `<pre>_idempotency_hash`; restricciones para las invariantes de estructura.

### Frontend

`newIdempotencyKey()` al abrir el formulario; reintento del 503 con la misma clave.

### Tests

`transactionRawMocks()` en los mocks de Prisma; test de arquitectura; verificación en vivo de interbloqueos y esperas.

## ADR relacionados

[ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0003](0003-autorizacion-permisos.md).
