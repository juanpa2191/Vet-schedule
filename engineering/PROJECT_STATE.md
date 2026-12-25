# Estado del proyecto

> Se actualiza cuando un cambio altera lo que está hecho, lo que falta o lo que está pendiente de decidir. No es un README: el detalle está en los documentos enlazados.

**Última actualización:** 2026-12-25 (fase 12, bloques A, B y C: desparasitación, carnet en PDF y sala de espera).

## En una línea

`veterinaria`: historia clínica veterinaria sobre la plantilla full-stack (Dandelion + Express + Prisma + MySQL). La base de seguridad está completa, con ids UUID (ADR-0014) y alcance por clínica (ADR-0005). Los ADR 0005 a 0019, el 0021 y el 0022 están implementados: catálogos, propietarios, mascotas, historia clínica, consulta, vacunación, fórmula, agenda, varias clínicas (ADR-0015), inventario (ADR-0016), caja y facturación con el proveedor DIAN simulado (ADR-0017), recordatorios con el canal simulado (ADR-0018) horario de atención con los festivos de Colombia (ADR-0019), desparasitación (ADR-0021) y sala de espera (ADR-0022), más el historial legible, la carga del inventario desde Excel y el carnet de vacunas y desparasitación en PDF. Plan: [`docs/plan-v1.md`](../docs/plan-v1.md).

## Arquitectura

Ver [`ARCHITECTURE.md`](ARCHITECTURE.md). Inventario y comandos: [`STACK.md`](STACK.md).

## Implementado — CONFIRMADO

Verificado en el código, con tests unitarios y en vivo contra MySQL 26.7 (2026-12-01).

| Área | Qué hay | Referencia |
| --- | --- | --- |
| Arranque | `npm run dev` crea `server/.env` con secretos generados, la BD, aplica `bdtemplate.sql` + migraciones (registradas con su huella), siembra catálogos y el primer administrador; verifica el catálogo de estados | DEC-037, DEC-025, DEC-011 |
| Autenticación | Login con bloqueo progresivo por cuenta y respuesta uniforme; access 15 min + refresh 7 días rotado con gracia de 30 s y detección de reuso; varias sesiones; logout; cambio de la propia contraseña (cierra las demás sesiones); tokens solo en cookies httpOnly | ADR-0001, DEC-002, DEC-003 |
| Autorización | Permisos por perfil más excepciones por usuario que conceden o niegan; `requirePermission` en todas las rutas de negocio; catálogo servido al cliente; menú armado desde `tbl_pages` según el permiso efectivo | ADR-0003, DEC-026 |
| Auditoría | Seis columnas de autoría con FK, eliminación lógica con evidencia, bitácora en la misma transacción, eventos de seguridad | ADR-0002, DEC-006, DEC-007, DEC-008 |
| Clínica y personal | Datos de la clínica (`admin/clinicSettings`), alcance por clínica desde la sesión (`req.user.cliId`, guardián del área `clinical`), perfiles Veterinario y Auxiliar, tarjeta profesional y firma del usuario (verificado en vivo, 2026-12-19) | ADR-0005 |
| Catálogos | Especies y razas globales, vacunas de la clínica con días de refuerzo; patrón `defineMaster` (servidor) y `MasterPage` + `createMasterApi` (cliente) con bloqueo, idempotencia, unicidad, dependientes y alcance de clínica (verificado en vivo, 2026-12-19) | ADR-0006, DEC-020, DEC-021 |
| Propietarios y mascotas | Propietarios con documento único por clínica y autorización de datos (Ley 1581) en la misma alta, consentimientos solo de inserción con revocación; mascotas con número de historia consecutivo por clínica, especie y raza del catálogo o escritas, edad aproximada convertida en fecha estimada, microchip único y fallecimiento; fichas de propietario y mascota (verificado en vivo, 2026-12-19) | ADR-0007, ADR-0008 |
| Historia clínica (base) | Registro base con estados en elaboración, cerrado y anulado; historial con motivo e id de operación unido a la bitácora; anulación; historia de la mascota en su ficha; registros abiertos del veterinario en el inicio; funciones de crear y de transición para los subtipos (verificado en vivo, 2026-12-19) | ADR-0009 |
| Consulta | Crear, editar abierta, cerrar (firma del responsable con tarjeta) y corregir con motivo; signos vitales con rangos posibles, examen por sistemas, diagnósticos y planes; curva de peso; eliminar una mascota con historia responde 409 (verificado en vivo, 2026-12-19). Cerrar con próximo control agenda la cita en el mismo paso | ADR-0010 |
| Vacunación | El auxiliar registra nombrando al veterinario y el veterinario cierra; vacuna del catálogo (de la especie) o escrita; lote vencido rechazado; próxima dosis sugerida por el servidor y editable; carnet de vacunas en la ficha (verificado en vivo, 2026-12-19). Carnet de vacunas y desparasitación en PDF desde la ficha ("Carnet en PDF", permiso 245 para los tres perfiles): clínica, mascota, propietario con nombre y teléfono, vacunas y desparasitaciones cerradas con su próxima fecha y "corregida el …", tablas que repiten el encabezado por página (verificado en vivo, 2026-12-25) | ADR-0011, [propuesta del carnet](adr/0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md) |
| Fórmula médica | Número consecutivo por clínica bajo bloqueo; medicamentos en texto libre; consulta de origen opcional; cierre con tarjeta y firma; corrección; PDF con `pdfkit` (`pdf.service.js`) solo de fórmulas cerradas, con firma y "corregida el …" (verificado en vivo, 2026-12-19) | ADR-0012 |
| Agenda | Citas por veterinario con estados (agendada, confirmada, atendida, no asistió, cancelada) e historial; sin cruces bajo el bloqueo del veterinario (probado con 5 envíos simultáneos: 1 cita); atender crea la consulta o la vacunación ligada; calendario por mes, semana, día y lista en el celular; próximas citas en la ficha (verificado en vivo, 2026-12-19) | ADR-0013 |
| Sala de espera | Estado "En sala" con la hora de llegada: llegó y deshacer (solo el día de la cita, en la zona de la clínica; deshacer vuelve a agendada o confirmada), urgente, atender y "se fue" (cancelar con motivo) desde la sala, la inasistencia no; llegada sin cita con veterinario, tipo y motivo que nace en sala y no se valida contra el horario ni los cruces (DOM-06 ajustada); marcar la llegada cancela el aviso pendiente; pantalla Sala de espera (`/clinical/waitingRoom`, página 309) con cuatro columnas (en el celular, pestañas): por llegar, en sala con los minutos de espera y las urgentes primero, en atención (cita atendida con el registro abierto) y atendidos hoy con "Cobrar"; se actualiza cada 30 segundos y al volver a la pestaña; botón "Llegó" en el detalle de la cita y marcas en el calendario; tarjeta en el inicio (verificado en vivo por la API, 2026-12-25) | ADR-0022, DOM-06 |
| Varias clínicas | Base compartida con alcance central de clínica en Prisma que falla cerrado; clínica Plataforma con el área `platform` (crear clínicas con su primer Administrador y contraseña temporal, editar, suspender); perfiles por clínica; especies y razas solo de la plataforma; cambio de contraseña obligatorio; 201 pruebas de aislamiento con dos clínicas contra MySQL en el CI (2026-12-22) | ADR-0015, DEC-045, DEC-046 |
| Inventario | Área `inventory` (DEC-047): productos por clínica (medicamento, vacuna, insumo, venta) con lotes y vencimiento; stock calculado desde movimientos solo de inserción y nunca negativo bajo el bloqueo del producto (probado con 5 salidas simultáneas sobre 3 disponibles: 3 aceptadas); entradas de compra con líneas y anulación; salidas, ajustes y bajas; historial; alertas de stock bajo, por vencer (días por clínica) y vencidos en pantalla y en el inicio; la vacunación elige el lote del inventario y descuenta una dosis al cerrar (2026-12-23) | ADR-0016, DEC-047 |
| Caja y facturación | Área `billing` (DEC-048): servicios cobrables con precio e IVA incluido; datos fiscales de la clínica y del propietario; turno de caja por usuario con base, ingresos y egresos, cierre con arqueo y PDF; ventas en borrador con las atenciones cerradas sugeridas, cobro con varios medios y cambio bajo `TURNO_CAJA → VENTA → PRODUCTO → RESOLUCION_FACTURACION` (probado con 4 cobros simultáneos de un producto con 2 en stock: 2 aceptados con números consecutivos); recibo interno en PDF; notas crédito con regreso al inventario; factura y nota crédito electrónicas con un proveedor simulado detrás de un adaptador, envío después del commit y reintento programado (`node-cron`); credenciales cifradas (2026-12-23) | ADR-0017, DEC-048 |
| Historial legible | El historial de un registro clínico muestra nombres (mascota con su historia, veterinario, vacuna, lote con su vencimiento, consulta de origen) y fechas formateadas en lugar de UUID y fechas ISO (2026-12-25) | ADR-0009, `auditDisplay.service.js` |
| Horario de atención | Horario semanal por clínica (hasta 4 tramos por día y fila de festivos), cierres puntuales, horario propio y ausencias de cada veterinario; festivos de Colombia calculados (18 por año); agendar, reprogramar y cerrar con control validan el horario con mensajes claros; urgencia fuera de horario con permiso, marcada; horas libres sugeridas; toda clínica arranca con lunes a viernes 8–18 y sábado 8–12 y la agenda avisa hasta que se revise; "Por revisar" lista las citas que un cambio dejó por fuera (2026-12-25) | ADR-0019, DOM-29 |
| Carga desde Excel | Plantilla `.xlsx` con listas, vista previa con errores por fila y confirmación todo o nada que crea los productos que faltan y una entrada "Inventario inicial"; solo el Administrador (2026-12-25) | ADR-0016, propuesta de 2026-12-24 |
| Recordatorios | Avisos de citas (24 h antes) y de próximas vacunas (7 días antes) por correo o WhatsApp, solo por los canales que el propietario autorizó; configuración por clínica apagada por defecto, con prueba de envío antes de activar; tarea cada 15 minutos con envío después del commit, ventana de envío y 3 intentos; pantalla con reenviar y no enviar; estado en la cita y en la ficha; fallidos en el inicio. **Canal simulado**: los mensajes se guardan, no salen (2026-12-25) | ADR-0018, DOM-27, DOM-28 |
| Desparasitación | Subtipo `DEWORMING` con la forma de la vacunación: interna, externa o las dos; producto del inventario (lote de un medicamento y cantidad con 2 decimales) o escrito; dosis, vía, peso; próxima fecha sugerida con los días de la clínica (90 y 30 por defecto, editables en Datos de la clínica) y editable; el Auxiliar registra y el veterinario cierra; cerrar descuenta la cantidad bajo `REGISTRO_CLINICO → PRODUCTO` (409 sin existencias) y anular la devuelve; recordatorio `DEWORMING_DUE` con el canal simulado; atención cobrable; cita de tipo desparasitación que al atenderse la crea; sección en la ficha de la mascota (verificado en vivo, 2026-12-25) | ADR-0021, DOM-32 |
| Identificadores | UUID v7 `char(36)` generado en el servidor (`newId()`) en todas las tablas de datos; catálogos de código con enteros fijos (verificado en vivo contra MySQL 8.4, 2026-12-19) | ADR-0014, DEC-044 |
| Integridad | `withTransaction` / `withLockedTransaction` (REPEATABLE READ, bloqueo primero, orden fijo, 3 s), reintento acotado en idempotentes, idempotencia por clave (probado con 4 envíos simultáneos: 1 registro) | ADR-0004, DEC-012, DEC-015, DEC-016 |
| Errores | Traducción única de errores de BD con las formas reales del adapter; mensajes de `UNIQUE` declarados | DEC-015, DEC-036 |
| Listados | `paginate` con tope de 100, filtros en `AND`, orden por lista blanca, conteos por estado | DEC-013, DEC-022 |
| Módulos | `auth`, `app/general` (menú), `app/health`, `security/users`, `security/profiles`, `security/permissions`, `admin/clinicSettings`, `admin/species`, `admin/breeds`, `admin/vaccines`, `clinical/owners`, `clinical/pets`, `clinical/clinicalRecords`, `clinical/consultations`, `clinical/vaccinations`, `clinical/prescriptions`, `clinical/appointments`, `platform/clinics`, `inventory/products`, `inventory/stockMovements`, `admin/services`, `admin/municipalities`, `billing/billingSettings`, `billing/cashSessions`, `billing/sales`, `billing/creditNotes`, `billing/electronicDocuments`, `clinical/schedules`, `clinical/reminders`, `clinical/dewormings` | [`ARCHITECTURE.md`](ARCHITECTURE.md), "Módulos base" |
| Cliente | Diseño Dandelion (Mint) en claro y oscuro por usuario; login; inicio; usuarios y perfiles con filtros, pestañas por estado, tabla/tarjetas, diálogos, confirmación, asignación de permisos | DEC-038, DEC-029, FRONTEND_STANDARD |
| PWA | Opcional con `VITE_PWA=true`: service worker con aviso de versión nueva, manifiesto, íconos; la API nunca va a caché; encabezados de caché del servidor (verificado instalable en Chrome) | DEC-039 |
| Diseño | Móvil primero como regla para toda pantalla nueva | DEC-040 |
| Componentes | Campos (texto, número, importe, porcentaje, selector con buscador, casilla, interruptor, opciones, fecha, fecha y hora, rango), secciones, lista editable de filas, datos y estados (vacío, error, carga), indicadores, avatar, calendario de eventos y gráficos; página de muestra `/dev/components` en desarrollo (verificada en 375 y 1440 px, claro y oscuro) | DEC-041, [`REUSE_CATALOG`](REUSE_CATALOG.md) |
| Tests | Cliente: 48 archivos, 157 tests (Vitest + Testing Library). Servidor: 58 suites, 459 tests unitarios (incluye guardianes de arquitectura, mayúsculas, punto flotante, fichas DEC, catálogos contra migraciones, catálogo de reutilizables, nombres de lo compartido y alcance de clínica), más 374 de aislamiento entre clínicas contra MySQL (`npm run test:isolation`). Recorrido en el navegador: 49 pruebas Playwright en Chromium (`e2e/`) | [`TESTING_STANDARD`](standards/TESTING_STANDARD.md) |
| CI | Auditoría, lint, tests (servidor y cliente), build, BD armada con el aprovisionador y deriva de Prisma (`.github/workflows/ci.yml`); recorrido en el navegador con capturas de cada pantalla (`.github/workflows/e2e.yml`) | DEC-030, DEC-035, [`CI_STANDARD`](standards/CI_STANDARD.md) |

## Parcial

| Área | Qué falta | Referencia |
| --- | --- | --- |
| Prueba en el navegador | El recorrido de Playwright en el CI (`e2e/`, 2026-12-22) cubre plataforma, primer ingreso, usuarios, perfiles, propietarios, mascotas, consulta, vacunación, fórmula con PDF, agenda, el aislamiento entre dos clínicas, el inventario (productos, entrada, alertas, salida, baja y vacuna con lote) y la caja (servicio, turno, cobro con cambio, recibo, nota crédito, arqueo, 2026-12-23), el historial legible, los horarios (horario por defecto, festivos, cierre, horas libres, urgencia), la carga desde Excel, los recordatorios con el canal simulado y la desparasitación con lote y su aviso, la descarga del carnet en PDF y la sala de espera (llegó, deshacer, llegada sin cita urgente, atender desde la sala, se fue; 2026-12-25). Falta en la caja: el modo electrónico en el navegador. Falta: catálogos, editar los datos de la clínica, consentimientos, fallecimiento, anulación, atender con vacuna, inasistencia, vista de teléfono y modo oscuro | [`e2e/README.md`](../e2e/README.md), [`debt/TECHNICAL_DEBT.md`](debt/TECHNICAL_DEBT.md) |
| Componentes del cliente | `SelectSocket`, `RouteDialog` y las extensiones de `MasterPage` (exportar, navegación, indicadores) se construyen con el primer módulo que los necesite | [`FRONTEND_STANDARD`](standards/FRONTEND_STANDARD.md), "Estado en esta plantilla" |

## No implementado

| Área | Referencia |
| --- | --- |
| Recuperación de contraseña por correo (necesita `nodemailer` y `tbl_password_resets`) | DEC-004 |
| Socket.IO (tiempo real, refresco de selectores) | ARCHITECTURE, "Tiempo real" |
| Notificaciones | ARCHITECTURE, "Módulos base" |
| Reportes Excel / PDF de los listados (el PDF de la fórmula, el recibo, el cierre de caja y el carnet de vacunas ya existen en `pdf.service.js`) | DEC-027 |
| Páginas puntuales por usuario (`tbl_user_pages`) | ADR-0003 |

## ADR vigentes

| Estado | ADR |
| --- | --- |
| Aceptado (base de la plantilla, pendiente de confirmar al adoptar) | ADR-0001 (salvo recuperación por correo y MFA), ADR-0002, ADR-0003, ADR-0004 |
| Aceptado e implementado | ADR-0005 (clínica y personal), ADR-0006 (catálogos), ADR-0007 (propietarios), ADR-0008 (mascotas), ADR-0009 (base de la historia clínica), ADR-0010 (consulta), ADR-0011 (vacunación), ADR-0012 (fórmula médica), ADR-0013 (agenda), ADR-0014 (UUID), ADR-0015 (varias clínicas), ADR-0016 (inventario), ADR-0017 (caja y facturación, con el proveedor DIAN simulado), ADR-0018 (recordatorios, con el canal simulado), ADR-0019 (horario de atención), ADR-0021 (desparasitación), ADR-0022 (sala de espera) |
| Aceptado, por implementar (fase 12) | ADR-0020 (adjuntos y foto de la mascota) |

## Pendiente de decidir

| Tema | Por qué importa |
| --- | --- |
| Caja y facturación ([ADR-0017](adr/0017-billing.md), implementado el 2026-12-23 con el proveedor simulado): el proveedor tecnológico de factura electrónica y quién lo contrata y paga | Bloquea el adaptador real (ficha 10.25) y salir a producción con factura electrónica |
| Recordatorios ([ADR-0018](adr/0018-reminders.md), implementado el 2026-12-25 con el canal simulado): el canal (correo, WhatsApp o los dos), el proveedor y quién paga y a nombre de quién se envía | Bloquea el adaptador real (ficha 11.27) y salir a producción con recordatorios |
| Adjuntos ([ADR-0020](adr/0020-attachments.md), pregunta C): cobrar o limitar el espacio por clínica al vender la app | La fase 12 solo lo mide |
| Catálogos de código (estados, páginas, permisos) con ids enteros o UUID | Quedaron enteros (ADR-0014, decisión 5) |
| Matriz de permisos por rol | Por defecto la de ADR-0005; cada fase la aplica a su módulo |
| Uno o varios propietarios por mascota | Recomendado: uno (ADR-0008) |
| Licencia de Dandelion Pro para este proyecto | DEC-038 |
| Nombre comercial del proyecto | Se usa `veterinaria` / "Historia Clínica Veterinaria" como nombre de trabajo |
| Pendiente legal: conservación de la historia clínica, supresión de datos (Ley 1581), firma escaneada, medicamentos de control | ADR-0007, ADR-0009, ADR-0012 |
| Zona horaria local para PM2 y el CI | `TZ` del proceso (la BD siempre en UTC, DEC-009) |
