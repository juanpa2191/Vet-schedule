# Lecciones de seguridad

Vulnerabilidades reales encontradas y corregidas en el proyecto de origen (una plantilla de administración heredada), resumidas como lección reutilizable: qué pasaba, por qué era grave y qué regla quedó. Son la fuente de la mayoría de las reglas de [`ENDPOINT_STANDARD`](../standards/ENDPOINT_STANDARD.md).

**Al adoptar:** este archivo se convierte en la bitácora del proyecto. Cada vulnerabilidad corregida agrega una sección con su evidencia (archivo, endpoint, cómo se verificó). Los hallazgos **no corregidos** van en la [deuda](../debt/TECHNICAL_DEBT.md), sección "Seguridad". Al heredar una plantilla de terceros, revisar cada sección de esta lista contra el código: casi todas aparecieron juntas.

## Secretos y arranque

- **Qué pasaba:** una contraseña maestra en el login y un secreto JWT de respaldo embebido en el código; dos módulos firmaban con secretos distintos.
- **Regla:** secretos solo en variables de entorno; el servidor **no arranca** sin ellos. Un secreto que estuvo en el código se rota.

## Cookies de sesión

- **Qué pasaba:** el token viajaba en una cookie legible desde JavaScript.
- **Regla:** cookies `httpOnly`, `secure` en producción, `sameSite: Strict`. La cookie con el perfil para pintar la UI es caché, no fuente de verdad, y no se envía al servidor.

## Recuperación de contraseña: fuga y enumeración

- **Qué pasaba:** el endpoint de "olvidé mi contraseña" devolvía el token de reset en el JSON (cualquiera restablecía cualquier cuenta) y respondía 404 o 200 según existiera el correo.
- **Regla:** el código va solo por correo, con hash y pocos intentos ([DEC-004](../decisiones/DEC-004-recuperacion-contrasena.md)). Respuesta **idéntica** en status, cuerpo y **tiempo** exista o no la cuenta: piso de duración fija y envío del correo desacoplado de la respuesta (la latencia del SMTP es otra fuga).

## Autorización ausente

- **Qué pasaba:** el modelo de permisos existía en la BD pero ninguna ruta lo verificaba: crear, editar o eliminar usuarios y perfiles, y asignar permisos, solo pedía estar logueado. Las rutas de lectura (listar usuarios, documentos, permisos de otros) tampoco. Un módulo de integración no tenía ni `verifyToken` y exponía datos personales sin sesión.
- **Regla:** `requirePermission` en toda ruta de negocio, también de lectura; una ruta sin permiso explícito es un defecto. Permisos de ver y de gestionar separados, con una decisión explícita de a quién se siembra cada uno. Verificado en vivo con un usuario sin permisos (403 en todas) y con uno con un solo permiso (pasa solo esa).

## Permisos copiados al crear el usuario

- **Qué pasaba:** al crear un usuario se copiaban los permisos de su perfil; un cambio posterior al perfil nunca llegaba a los usuarios existentes.
- **Regla:** el permiso efectivo se **resuelve en cada petición** ([ADR-0003](../adr/0003-autorizacion-permisos.md)). No se copia lo que se puede resolver al consultar.

## Bypass por id

- **Qué pasaba:** "ser administrador" era un `if (useId === 1)` en el servidor y en el cliente.
- **Regla:** el administrador es un perfil con todos los permisos, sembrado por el seed. Todo permiso nuevo se le otorga en el seed; si no, queda bloqueado como cualquier otro.

## Autoconcesión

- **Qué pasaba:** quien podía asignar permisos se los asignaba a sí mismo. Al prohibirlo, apareció un camino en dos pasos: dar todos los permisos a otro perfil y asignárselo editando el propio usuario.
- **Regla:** decidir explícitamente qué se prohíbe sobre uno mismo y cerrar **todos** los caminos (perfil propio, estado propio, páginas propias, eliminarse). La base mínima es: nadie se elimina a sí mismo y la propia contraseña se cambia dando la actual.

## IDOR

- **Qué pasaba:** "mi cuenta", "mis notificaciones", "mi menú" tomaban el `useId` de la query o el body: cambiando ese valor se leían o modificaban datos ajenos. Marcar una notificación como leída no verificaba que fuera del usuario.
- **Regla:** el sujeto sale de `req.user`. Un endpoint de autoservicio lo es por implementación, no por nombre. Un recurso hijo se busca con el dueño en el `where`.

## Identidad enviada por el cliente

- **Qué pasaba:** el cliente mandaba el autor (`useBy`, `updatedBy`…) y un encabezado propio con el usuario en cada petición; el servidor a veces los usaba.
- **Regla:** el cliente no envía la identidad de la sesión en ningún campo ni encabezado ([DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md)). Tests de controller verifican que un autor falsificado se ignora.

## Socket.IO y CORS

- **Qué pasaba:** el handshake aceptaba un `userId` sin verificar (cualquiera se unía a la sala de otro); un evento con datos de un usuario se emitía a todos (`io.emit`); los orígenes permitidos de HTTP y de sockets eran distintos.
- **Regla:** handshake autenticado con el mismo JWT y usuario activo; eventos dirigidos a `user:<id>`; una sola lista de orígenes para HTTP y sockets.

## Verificación de sesión duplicada

- **Qué pasaba:** dos verificaciones de sesión con criterios distintos (una aceptaba un estado que no existía).
- **Regla:** un solo middleware de sesión; los demás confían en `req.user`.

## Eliminación en uso y limpieza de dependientes

- **Qué pasaba:** se eliminaba un perfil con usuarios activos; sus tablas de permisos quedaban huérfanas y podían "resucitar" al reactivarlo. Editar con el estado "eliminado" saltaba la verificación de eliminar.
- **Regla:** eliminar bajo bloqueo, contando dependientes; limpiar en la misma transacción lo que quedaría huérfano, con evidencia en la bitácora. El estado editable desde `save` solo admite activo/inactivo; eliminar va solo por su endpoint.

## Errores: código, mensaje y logs

- **Qué pasaba:** el middleware de errores leía solo `err.status`, así que casi todo error de negocio respondía 500. El mensaje de errores no clasificados llegaba al cliente (rutas, textos del driver). El duplicado no decía qué dato se repetía. El logger HTTP guardaba el body de las peticiones con error (contraseñas incluidas) y el cliente hacía `console.error` del error de axios del login (con el body en claro). Helmet, rate limit y logger existían pero no estaban montados.
- **Regla:** [`ERROR_HANDLING_STANDARD`](../standards/ERROR_HANDLING_STANDARD.md). Un error con código es mensaje curado; sin código, genérico en producción. Nunca el body en logs. Verificar que lo que existe esté montado.

## Endpoints muertos o rotos

- **Qué pasaba:** rutas que apuntaban a tablas inexistentes seguían montadas (una exponía datos sin sesión); el cliente llamaba a endpoints que no existían; había un flujo paralelo y obsoleto de recuperación.
- **Regla:** no se deja código muerto "por si acaso". Lo que no tiene tabla ni llamador se elimina; lo que el cliente llama y no existe, se implementa o se quita del cliente.

## Validación de entrada y SQL dinámico

- **Qué pasaba:** `express-validator` instalado y sin uso. Un endpoint armaba `UPDATE t SET ${field} = ?` con `field` del body (cualquiera con permiso de editar se ascendía a administrador). Un `IN (${csv})` interpolaba una columna CSV. `ORDER BY ${sortField}` venía directo del cliente.
- **Regla:** esquema de validación en todo endpoint; nombres de columna solo desde listas blancas del service; todo valor parametrizado; relaciones N:M en tablas puente.

## Acceso a datos fuera de la transacción

- **Qué pasaba:** una función de consulta tomaba una conexión nueva del pool si se omitía el parámetro de conexión: una escritura que debía ir en la transacción se confirmaba sola.
- **Regla:** Prisma como único acceso y una utilidad única de transacción; un test de arquitectura falla si vuelve mysql2 o `prisma.$transaction` ([DEC-001](../decisiones/DEC-001-prisma-acceso-unico.md), [DEC-012](../decisiones/DEC-012-transacciones-bloqueos.md)).

## Concurrencia sin bloqueo

- **Qué pasaba:** sin `FOR UPDATE` ni aislamiento declarado: se eliminaba un perfil mientras otra petición lo asignaba; dos cambios de contraseña se pisaban; la bitácora guardaba un "valor anterior" viejo.
- **Regla:** [ADR-0004](../adr/0004-integridad-transaccional.md): bloqueo primero, orden fijo, `REPEATABLE READ` declarado.

## Interbloqueos con forma inesperada

- **Qué pasaba:** el error de interbloqueo real del adapter no tenía la forma documentada; el código no lo reconocía y habría respondido 500.
- **Regla:** los errores del driver se reconocen por la forma **capturada contra la BD real**, en un solo clasificador usado por la utilidad y el middleware ([DEC-015](../decisiones/DEC-015-reintento-interbloqueo.md)).

## Idempotencia ausente

- **Qué pasaba:** un doble clic, un reenvío o el reintento automático tras renovar la sesión creaban dos registros iguales.
- **Regla:** `Idempotency-Key` generada al abrir el formulario y guardada en la fila creada ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)).

## Listados sin tope

- **Qué pasaba:** un listado aceptaba `paginate: false` y devolvía la tabla completa.
- **Regla:** helper único con tope fijo; nada del cliente lo quita ([DEC-013](../decisiones/DEC-013-paginacion.md)). La tabla completa solo por el reporte, con su propio tope ([DEC-027](../decisiones/DEC-027-reportes-listados.md)).

## Zona horaria

- **Qué pasaba:** la sesión MySQL en la zona del sistema y el adapter leyendo como UTC: fechas desfasadas horas (vencimientos de sesiones, bloqueos y códigos).
- **Regla:** la conexión fija UTC ([DEC-009](../decisiones/DEC-009-zona-horaria-utc.md)).

## Catálogo de permisos duplicado

- **Qué pasaba:** los ids de permisos vivían en el servidor y en una copia del cliente. Al centralizarlos, apareció otra trampa: con el catálogo cargando, `hasPermission(undefined)` es `true` y los botones aparecían un instante.
- **Regla:** el cliente lee el catálogo por API; la sesión no termina de inicializar hasta tenerlo; `canDo` comprueba que el id exista.

## Cliente HTTP que solo trataba el 401

- **Qué pasaba:** 403, 409 y 503 caían en un rechazo genérico y las pantallas solo hacían `console.error`.
- **Regla:** interceptor con casos explícitos (401 renueva una vez, 403 no cierra sesión, 409 propaga el body, 503 reintenta una vez) y `showError` en cada pantalla.

## Filtro del cliente que reemplaza el alcance

- **Qué pasaba:** el `where` del alcance y el filtro del cliente usaban la misma clave; el filtro pisaba al alcance y un usuario limitado veía datos de otro alcance.
- **Regla:** filtros por campo siempre en un `AND` aparte; el alcance es condición propia. Test de regresión "el filtro se suma al alcance".

## Datos de otro alcance en conteos

- **Qué pasaba:** un listado devolvía un conteo calculado sobre todo el sistema, que revelaba información fuera del alcance del usuario.
- **Regla:** todo dato derivado (conteos, sumas) se calcula dentro del alcance, o solo se envía con el permiso de ver todo.

## Autocompletado de contraseña

- **Qué pasaba:** el navegador rellenaba el campo de contraseña del formulario de **otro** usuario con la del administrador conectado; cada edición le cambiaba la contraseña y le cerraba la sesión.
- **Regla:** `autoComplete="new-password"` en campos de contraseña de formularios de gestión; editar el propio usuario no cambia la propia contraseña (va por "Cambiar contraseña" con la actual).

## Rastreador de la plantilla

- **Qué pasaba:** el `index.html` de la plantilla comercial cargaba un píxel de seguimiento de su autor: cada visita avisaba a un tercero y ejecutaba su JavaScript.
- **Regla:** el cliente no carga scripts de terceros que el proyecto no pida. Revisar `index.html` al adoptar o actualizar una plantilla.
