# Plan de la v1: historia clínica veterinaria

> Documento de trabajo (backlog), no es regla: las reglas están en [`engineering/`](../engineering/README.md). Escrito el 2026-12-19 a partir del alcance que Juan confirmó el 2026-12-18 (documento "App veterinaria: módulos de la v1 y modelo de datos") y de la plantilla `template-react-node`.

## 1. De dónde sale este proyecto

Es una copia de la plantilla `template-react-node` (sin su historial de git; la plantilla no se modificó). La plantilla trae:

- **Cliente** React 19 + Vite 7 + MUI 7 con el diseño de Dandelion Pro; **servidor** Express 4 + Prisma 7 sobre MySQL 8.
- La base de seguridad completa: login con sesiones en cookies, usuarios, perfiles, permisos por perfil y por usuario, menú según permisos, bitácora, transacciones con bloqueo, idempotencia, modo oscuro, PWA opcional, tests y CI.
- **`engineering/`**, el sistema de ingeniería: el protocolo de trabajo ([`AGENT_WORKFLOW`](../engineering/AGENT_WORKFLOW.md)), estándares por capa, patrones, invariantes, ADR y fichas DEC. Cada módulo tiene **su ADR** (qué se decidió y por qué) y, junto a él, una carpeta por cambio con el **desglose en fichas** pequeñas, los reportes de implementación y los de pruebas funcionales.
- El reparto de trabajo entre agentes ([`AGENT_ORCHESTRATION`](../engineering/AGENT_ORCHESTRATION.md)): la sesión principal planifica y desglosa, el subagente `implementador` hace cada ficha con sus tests unitarios, y el `verificador-funcional` prueba lo integrado en `npm run qa` (BD y puertos aparte).

Lo que ya se adaptó en la copia: nombre del proyecto en `CLAUDE.md`, `README.md` y los `package.json`, `APP_NAME` / `VITE_APP_NAME`, y la base de datos de desarrollo por defecto (`veterinaria_dev`).

## 2. Ajustes al alcance para encajar en la plantilla

El alcance aprobado se mantiene. Estos puntos del documento de alcance cambian de forma para seguir las reglas de la plantilla:

| Documento de alcance | En este proyecto | Por qué |
| --- | --- | --- |
| Ids UUID | UUID versión 7 en `char(36)`, generado en el servidor, con prefijo de tabla (`pet_id`, `own_id`), en **todas** las tablas de datos, también las base de la plantilla; solo estados, páginas y permisos siguen con ids enteros fijos | Juan lo decidió el 2026-12-19; ya implementado ([ADR-0014](../engineering/adr/0014-domainIds.md), [DEC-044](../engineering/decisiones/DEC-044-uuid-todas-las-tablas.md)) |
| Nombres en español (`Mascota`, `RegistroClinico`) | En inglés en el código y la BD (`tbl_pets`, `tbl_clinical_records`); en español en pantalla | [DEC-017](../engineering/decisiones/DEC-017-areas-idioma-nombres.md) |
| Campo `rol` con tres valores | Tres **perfiles** sembrados: Administrador, Veterinario y Auxiliar | La plantilla ya trae perfiles y permisos ([ADR-0005](../engineering/adr/0005-clinicSettings.md)) |
| `clinica_id` en todas las tablas | `cli_id` solo en las raíces; los hijos lo heredan | Misma protección con menos columnas ([ADR-0005](../engineering/adr/0005-clinicSettings.md)) |
| Tabla `CambioRegistro` con antes y después en JSON | Bitácora de la plantilla (campo, antes, después) + historial con el motivo, ligados por operación | No duplicar la auditoría ([ADR-0009](../engineering/adr/0009-clinicalRecords.md)) |
| Corrección en cualquier momento | Registro **abierto** (se edita libre) → **cerrado** (firmado, solo se corrige con motivo) → **anulado** | Separa borrador de historia firmada ([ADR-0009](../engineering/adr/0009-clinicalRecords.md)) |
| Unidades de peso y temperatura por clínica | Fijas: kg y °C | Una clínica en Colombia |

## 3. Decisiones que esperan a Juan

Cada una bloquea la fase indicada. Hay una recomendación para cada una.

1. ~~Aceptar los ADR 0005 a 0013 y las fichas DEC-042 y DEC-043.~~ Juan pidió implementarlos el 2026-12-19; ADR-0005 y ADR-0014 ya están implementados.
2. **Catálogos de código con ids enteros** (estados, páginas, permisos): quedaron fuera del cambio a UUID porque son constantes del código, no datos que se crean (ADR-0014, decisión 5). Si los quieres también en UUID, es un cambio más. No bloquea nada.
3. **Una o varias clínicas:** la v1 quedó con una, con `cli_id` en las raíces para crecer (ADR-0005). Juan quiere vender a varias veterinarias (2026-12-22): Juan aprobó [ADR-0015](../engineering/adr/0015-multiClinic.md) el 2026-12-22 con sus cinco valores (perfiles por clínica, especies y razas solo de la plataforma, una cuenta por clínica, área `platform`, clínica que se va se suspende y se conserva). Es la fase 8.
4. **Matriz de permisos por rol** de ADR-0005, sobre todo: ¿el auxiliar registra vacunas? ¿el veterinario puede anular sus registros? Bloquea la fase 1. Por defecto se aplica la de ADR-0005 tal como está.
5. **Un propietario por mascota:** recomiendo uno, como OkVet, con el contacto autorizado para la pareja o el familiar (ADR-0008). Bloquea la fase 3.
6. **Desparasitación en la v1:** es el tipo más barato de sumar (casi igual a la vacunación). Por defecto quedó fuera de la v1 (fase 6, 2026-12-19); si Juan la quiere, es una ficha más con la forma de la vacunación. Entra en la fase 12 ([ADR-0021](../engineering/adr/0021-dewormings.md), propuesto el 2026-12-25).
7. **Dependencia `pdfkit`** para la fórmula en PDF (ADR-0012). Instalada en la fase 6 (2026-12-19), como la nombra el ADR y DEC-027.
8. **Licencia de Dandelion Pro** para este proyecto, o reemplazar sus imágenes ([DEC-038](../engineering/decisiones/DEC-038-dandelion-base-visual.md)). Antes de publicar.
9. **ADR y DEC base de la plantilla** (0001 a 0004, DEC-001 a DEC-041): aceptarlos como están o reemplazar alguno ([`engineering/README`](../engineering/README.md), "Cómo usar esta plantilla"). Recomiendo aceptarlos todos.
10. **Pendiente legal** (con un abogado, no bloquea el código): tiempo de conservación de la historia clínica, supresión de datos con historia asociada (Ley 1581), validez de la firma escaneada y fórmulas de medicamentos de control especial.
11. ~~**Inventario (ADR-0016):** aprobar o cambiar los 15 valores por defecto del ADR.~~ Juan lo aprobó tal cual el 2026-12-23 ("Aprobar así"). La fase 9 espera su visto bueno para implementarse.
12. **Caja y facturación (ADR-0017):** ~~aprobar los 15 valores por defecto~~ Juan los aprobó tal cual el 2026-12-23 ("Aprobar así"). Falta elegir el proveedor tecnológico de factura electrónica y el modelo comercial (quién contrata y paga el proveedor). El proveedor no bloquea la fase: se construye con un proveedor simulado; sí bloquea la ficha 10.25 y salir a producción con factura electrónica.
13. **Fase 11:** ~~aprobar los valores por defecto~~ Juan los aprobó el 2026-12-25 ("lo apruebo asi") con un cambio: toda clínica pone su horario laboral y la agenda tiene en cuenta los festivos colombianos (ADR-0019, decisiones 3 y 7). Aprobados: [ADR-0018](../engineering/adr/0018-reminders.md) (recordatorios), [ADR-0019](../engineering/adr/0019-schedules.md) (horario de atención y disponibilidad) y de las propuestas de [historial legible](../engineering/adr/0009-clinicalRecords/2026-12-24-historial-legible/propuesta.md) y de [carga desde Excel](../engineering/adr/0016-inventory/2026-12-24-carga-excel/propuesta.md), con la dependencia `exceljs`. Sigue abierto en los recordatorios: el canal (correo, WhatsApp o los dos), el proveedor y quién paga y a nombre de quién envía (preguntas A, B y C de ADR-0018). No bloquean la fase: se construye con un canal simulado; sí bloquean la ficha 11.27 y salir a producción con recordatorios.

14. **Fase 12:** ~~aprobar los valores por defecto~~ Juan los aprobó tal cual el 2026-12-25 ("Aprobar así"), con `multer` y los archivos en el disco del servidor (preguntas A y B). Aprobados: [ADR-0020](../engineering/adr/0020-attachments.md) (adjuntos y foto de la mascota), [ADR-0021](../engineering/adr/0021-dewormings.md) (desparasitación), [ADR-0022](../engineering/adr/0022-waitingRoom.md) (sala de espera) y de la propuesta del [carnet en PDF](../engineering/adr/0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md). Sigue abierta la pregunta **C** de ADR-0020: cobrar o limitar el espacio por clínica al vender la app (la fase solo lo mide); no bloquea la fase. La fase 12 quedó terminada el 2026-12-25.
15. **Fase 13, bandeja de WhatsApp ([ADR-0023](../engineering/adr/0023-conversations.md)):** Hecha el 2026-12-26 con el proveedor simulado. ~~aprobar o cambiar los 9 valores por defecto~~ Juan los aprobó tal cual el 2026-12-26 ("Aprobar así"). Para conectar el WhatsApp real, Juan decide el proveedor (Meta directa como Tech Provider o un intermediario), quién paga a Meta, qué número usa cada clínica y el despliegue en una dirección HTTPS fija (preguntas A a D). No bloquean construir la fase con el proveedor simulado. Si se aprueba, responde para WhatsApp las preguntas A, B y C de ADR-0018. Siguen abiertas las preguntas A a D.

## 4. Fases

Cada fase termina con lint, tests y QA funcional en verde. Antes de cada una se escribe su desglose en `engineering/adr/NNNN-<módulo>/<fecha>-alta/desglose.md` con [`templates/TASK_BREAKDOWN.md`](../engineering/templates/TASK_BREAKDOWN.md), una vez aprobado el ADR. Las fichas listadas aquí son el borrador de ese desglose (título y orden), no las fichas completas.

### Fase 0: adopción

| # | Ficha | Capa |
| --- | --- | --- |
| 0.1 | Instalar las skills graphify y caveman, el CLI de graphify y sus hooks | Herramientas |
| 0.2 | Primer arranque (`npm install`, `npm run dev`, `DATABASE_URL`), CI en verde en el repo nuevo | Infra |
| 0.3 | Marcar los ADR y DEC base como aceptados (decisión 9) y actualizar `PROJECT_STATE` | Documentación |

### Fase 1: clínica, personal y alcance (ADR-0005 y ADR-0014) — terminada el 2026-12-19

| # | Ficha | Capa |
| --- | --- | --- |
| 1.0 | ~~Soporte de UUID en el código común y en las tablas base~~ Hecho el 2026-12-19 (ADR-0014, DEC-044) | Servidor + BD |
| 1.1 | Migración `tbl_clinics` + semilla de la clínica | BD |
| 1.2 | Migración `ALTER TABLE tbl_users` (`cli_id`, `use_professional_card`) y `tbl_user_signatures` | BD |
| 1.3 | Semilla de páginas y permisos 100–109; perfiles Veterinario y Auxiliar con su matriz | BD + seed |
| 1.4 | `CLINICA` en `LOCK_ORDER`; resolución de la clínica desde la sesión | Servidor |
| 1.5 | Test guardián del alcance de clínica en el área `clinical` | Servidor |
| 1.6 | `clinicSettings`: obtener y editar (service, validación, controller, rutas) | Servidor |
| 1.7 | `security/users`: tarjeta profesional | Servidor |
| 1.8 | `security/users`: subir y reemplazar la firma (validación por contenido, 200 KB) | Servidor |
| 1.9 | Pantalla de datos de la clínica | Cliente |
| 1.10 | Diálogo de usuario: tarjeta profesional y firma | Cliente |
| 1.11 | Documentación: `PROJECT_STATE`, ADR-0005 a *Aceptado*, carpeta del cambio | Docs |

### Fase 2: catálogos (ADR-0006, nivel 1, ~10 fichas) — terminada el 2026-12-19

`defineMaster` y `MasterPage` (DEC-020, DEC-021) se construyen aquí, con `admin/species` como primer catálogo; `breeds` y `vaccines` los reutilizan. Semillas de especies, razas y vacunas.

Hecho: migraciones `0009` a `0012` (tablas, 10 especies, 25 razas, 5 vacunas, páginas 102–104 y permisos 110–134), patrón de catálogos en servidor y cliente, y las tres pantallas. Reporte en [`engineering/adr/0006-veterinaryCatalogs/2026-12-19-alta/`](../engineering/adr/0006-veterinaryCatalogs/2026-12-19-alta/01-implementacion.md).

### Fase 3: propietarios y mascotas (ADR-0007, ADR-0008, nivel 2, ~16 fichas) — terminada el 2026-12-19

Propietarios con alta + consentimiento en una transacción, consentimientos (registrar, revocar), mascotas con número de historia, edad estimada (`petsTerms.js`), fallecimiento y cambio de propietario; ficha de la mascota (sin historia todavía).

Hecho: migraciones `0013` a `0015` (propietarios, consentimientos, mascotas, páginas 200–210 y permisos 200–215), módulos `clinical/owners` y `clinical/pets`, pantallas con ficha. Reporte en [`engineering/adr/0007-owners/2026-12-19-alta/`](../engineering/adr/0007-owners/2026-12-19-alta/01-implementacion.md).

### Fase 4: base de la historia clínica (ADR-0009, nivel 3, ~8 fichas) — terminada el 2026-12-19

`tbl_clinical_records` + historial, reglas de transición puras (`clinicalRecordsTerms.js`), anulación, historia de la mascota como línea de tiempo, vista de cambios de un registro, lista de "mis registros abiertos" en el inicio. Spec de workflow ([`WORKFLOW_TEMPLATE`](../engineering/templates/WORKFLOW_TEMPLATE.md)) antes del desglose.

Hecho: migraciones `0016` y `0017`, módulo `clinical/clinicalRecords` con las funciones para los subtipos, historia en la ficha de la mascota y registros abiertos en el inicio. Spec y reporte en [`engineering/adr/0009-clinicalRecords/2026-12-19-alta/`](../engineering/adr/0009-clinicalRecords/2026-12-19-alta/01-implementacion.md).

### Fase 5: consulta (ADR-0010, nivel 3, ~10 fichas) — terminada el 2026-12-19

Crear, editar abierta, cerrar, corregir; examen por sistemas como lista editable; curva de peso. El cierre con próximo control se completa en la fase 7.

Hecho: migraciones `0018` y `0019`, módulo `clinical/consultations`, formulario por secciones, cierre y corrección desde el detalle, curva de peso en la ficha. Reporte en [`engineering/adr/0010-consultations/2026-12-19-alta/`](../engineering/adr/0010-consultations/2026-12-19-alta/01-implementacion.md).

### Fase 6: vacunación y fórmula (ADR-0011, ADR-0012, nivel 3, ~14 fichas) — terminada el 2026-12-19

Vacunación con `preview_next_dose` y registro rápido; fórmula con ítems, `pdf.service.js` (`pdfkit`) y PDF con firma. Pueden ir en paralelo (no comparten archivos).

Hecho: migraciones `0020` a `0022`, módulos `clinical/vaccinations` y `clinical/prescriptions`, `pdf.service.js`, carnet de vacunas en la ficha, diálogos de vacuna y fórmula, impresión del PDF desde el detalle. Reportes en [`engineering/adr/0011-vaccinations/2026-12-19-alta/`](../engineering/adr/0011-vaccinations/2026-12-19-alta/01-implementacion.md) y [`engineering/adr/0012-prescriptions/2026-12-19-alta/`](../engineering/adr/0012-prescriptions/2026-12-19-alta/01-implementacion.md).

### Fase 7: agenda (ADR-0013, nivel 3 + operaciones de nivel 4, ~12 fichas) — terminada el 2026-12-19

Citas con estados e historial, validación de cruces bajo bloqueo del veterinario, calendario por día y semana (lista del día en el celular), atender una cita (crea el registro ligado) y cierre de consulta que agenda el control (ADR-0010, decisión 5).

Hecho: migraciones `0023` y `0024`, módulo `clinical/appointments`, página Agenda con calendario y filtro por veterinario, detalle con acciones, próximas citas en la ficha y cierre de consulta con control. Reporte en [`engineering/adr/0013-appointments/2026-12-19-alta/`](../engineering/adr/0013-appointments/2026-12-19-alta/01-implementacion.md).

### Fase 8: varias clínicas (ADR-0015) — terminada el 2026-12-22

Hecho: migraciones `0025` y `0026`, alcance central de clínica, área `platform/clinics`, perfiles por clínica, contraseña temporal, pantallas y 201 pruebas de aislamiento en el CI. Reporte en [`engineering/adr/0015-multiClinic/2026-12-22-alta/`](../engineering/adr/0015-multiClinic/2026-12-22-alta/01-implementacion.md). Desglose que se siguió, con las decisiones del ADR (perfiles por clínica, especies y razas solo de la plataforma, una cuenta por clínica, área `platform`):

| # | Ficha | Capa |
| --- | --- | --- |
| 8.1 | `clinicScope.service.js`: contexto por petición con `AsyncLocalStorage` y `runWithoutClinicScope`, con tests | Servidor |
| 8.2 | Middleware de alcance después de `verifyToken`, montado en las rutas de negocio | Servidor |
| 8.3 | Extensión de Prisma: `CLINIC_SCOPED_MODELS`, `cli_id` en lecturas, escrituras y creaciones, falla cerrado; tests por tipo de operación | Servidor |
| 8.4 | Guardianes: lista de modelos contra `schema.prisma`, sin consultas en crudo en las áreas de negocio, `runWithoutClinicScope` solo en `platform` y `bootstrap` (reemplaza `clinicScope.guard.test.js`) | Tests |
| 8.5 | Migración: estado de la clínica, clínica "Plataforma" con id fijo, perfil Administrador de plataforma, marca de contraseña temporal en `tbl_users` | BD |
| 8.6 | Migración: `cli_id` y `pro_is_base` en `tbl_profiles`, perfiles actuales a la clínica existente, FK compuesta `(cli_id, pro_id)` desde `tbl_users`; `db pull` | BD |
| 8.7 | `security/profiles` y `security/users` con perfiles por clínica | Servidor |
| 8.8 | Semilla de páginas y permisos de `platform` (rango 900); quitar a las clínicas gestionar especies y razas | BD + seed |
| 8.9 | `verifyToken` rechaza usuarios de clínicas suspendidas; cambio de contraseña obligatorio en el primer ingreso | Servidor |
| 8.10 | `platform/clinics`: listar y consultar (sin datos clínicos) | Servidor |
| 8.11 | `platform/clinics`: crear clínica con perfiles base, vacunas base y primer Administrador en una transacción idempotente | Servidor |
| 8.12 | `platform/clinics`: editar y suspender (bloqueo `CLINICA`) | Servidor |
| 8.13 | Pantallas de `platform`: lista, alta con primer usuario, editar y suspender | Cliente |
| 8.14 | Pantalla de cambio de contraseña obligatorio; especies y razas solo de consulta en las clínicas | Cliente |
| 8.15 | Suite de aislamiento con dos clínicas contra MySQL, en el trabajo del CI con BD | Tests + CI |
| 8.16 | Documentación: ficha DEC de la regla para tablas nuevas, `PROJECT_STATE`, ADR-0015 a *Aceptado*, carpeta del cambio | Docs |

Orden: 8.1 → 8.4 primero (no cambian el comportamiento visible), luego BD, servidor y cliente. 8.15 se escribe junto con 8.3 y crece con cada ficha.

### Fase 9: inventario (ADR-0016, nivel 2 con operaciones de nivel 4) — terminada el 2026-12-23

Hecho: migraciones `0027` y `0028`, área `inventory` (productos, lotes, entradas, salidas, ajustes, bajas e historial), lote del inventario en la vacunación con descuento al cerrar, alertas en pantalla, 43 pruebas de aislamiento nuevas y el recorrido e2e del inventario. Reporte en [`engineering/adr/0016-inventory/2026-12-23-alta/`](../engineering/adr/0016-inventory/2026-12-23-alta/01-implementacion.md). Desglose que se siguió, con los valores que Juan aprobó en el ADR el 2026-12-23 (área `inventory`, stock calculado desde movimientos y nunca negativo, vacuna descontada al cerrarla, fórmula sin descuento, alertas en pantalla con 60 días):

| # | Ficha | Capa |
| --- | --- | --- |
| 9.1 | Ficha DEC del área `inventory`; registrarla en `MODULE_STANDARD`; ampliar DEC-043 (prefijos `prd`, `plt`, `sen`, `smv`, rango 400–419, `LOCK_ORDER`) | Docs |
| 9.2 | Migración: `tbl_products` y `tbl_product_lots`, con `CHECK` de tipo y unidad; `db pull` | BD |
| 9.3 | Migración: `tbl_stock_entries`, `tbl_stock_entry_lines` y `tbl_stock_movements` con FK compuestas y `CHECK` de signo; `db pull` | BD |
| 9.4 | Migración: `cli_inventory_expiry_days` en `tbl_clinics` y `plt_id` en `tbl_vaccinations`; páginas y permisos 400–419 con la matriz del ADR | BD + seed |
| 9.5 | `PRODUCTO` y `ENTRADA_INVENTARIO` en `LOCKABLE` y `LOCK_ORDER`; tres modelos en `CLINIC_SCOPED_MODELS`; ADR-0004 al día | Servidor |
| 9.6 | `inventoryTerms.js`: signo por tipo, validación de cantidades decimales, FEFO y reglas de alerta, con tests | Servidor |
| 9.7 | `inventory/products`: listar con stock y alertas, consultar con lotes | Servidor |
| 9.8 | `inventory/products`: crear y editar (lote interno para productos sin lotes, vacuna ligada) | Servidor |
| 9.9 | `inventory/products`: activar e inactivar; no eliminar con movimientos | Servidor |
| 9.10 | `inventory/stockMovements`: funciones con `tx` (stock de un lote bajo bloqueo, registrar salida, revertir) | Servidor |
| 9.11 | `inventory/stockMovements`: registrar entrada con líneas | Servidor |
| 9.12 | `inventory/stockMovements`: anular entrada | Servidor |
| 9.13 | `inventory/stockMovements`: salida, ajuste y baja; historial con filtros | Servidor |
| 9.14 | `clinical/vaccinations`: lote del inventario, descuento al cerrar, reverso al anular y al corregir | Servidor |
| 9.15 | Datos de la clínica: días para "por vencer" | Servidor + cliente |
| 9.16 | Pantalla de productos: lista con pestañas de alertas, diálogo de producto | Cliente |
| 9.17 | Ficha del producto: lotes, movimientos, diálogos de salida, ajuste y baja | Cliente |
| 9.18 | Pantallas de entradas: lista, alta con líneas, anulación | Cliente |
| 9.19 | Selector de lote en el diálogo de vacunación; indicadores en el inicio | Cliente |
| 9.20 | Aislamiento entre clínicas de los endpoints nuevos; recorrido e2e del inventario | Tests + CI |
| 9.21 | Documentación: invariantes, `PROJECT_STATE`, ADR-0016 a *Aceptado*, carpeta del cambio | Docs |

Orden: 9.1 → 9.5, luego 9.6 → 9.14 en el servidor, después el cliente. 9.20 crece con cada ficha del servidor.

### Fase 10: caja y facturación (ADR-0017, nivel 3 con operaciones de nivel 4) — terminada el 2026-12-23 con el proveedor simulado (falta la ficha 10.25)

Desglose con los valores del ADR (área `billing`, precio con IVA incluido, venta abierta → pagada, turno de caja por usuario con arqueo, recibo interno o factura electrónica por un proveedor con API detrás de un adaptador, envío después del commit con reintento, nota crédito). Juan aprobó el ADR y pidió implementarlo el 2026-12-23. Reporte en [`engineering/adr/0017-billing/2026-12-23-alta/`](../engineering/adr/0017-billing/2026-12-23-alta/01-implementacion.md); la ficha 10.25 (adaptador real) espera la decisión del proveedor.

| # | Ficha | Capa |
| --- | --- | --- |
| 10.1 | Ficha DEC del área `billing`; registrarla en `MODULE_STANDARD`; ampliar DEC-043 (prefijos `svc`, `csh`, `cmv`, `sal`, `sln`, `spy`, `irs`, `edc`, `cnt`, `cnl`; rango 500–549; `LOCK_ORDER`) | Docs |
| 10.2 | `common/utils/money.utils.js` (DEC-024): `toMoney`, `roundMoney`, `moneyText`, `sumMoney` y desglose de precio con IVA incluido; batería de casos límite | Servidor |
| 10.3 | Migración: catálogo global de municipios DANE sembrado; datos fiscales en `tbl_clinics` y `tbl_owners`; `db pull` | BD |
| 10.4 | Migración: `tbl_services`; `prd_vat_treatment` en `tbl_products` (existentes en `IVA_19`); `db pull` | BD |
| 10.5 | Migración: `tbl_cash_sessions` y `tbl_cash_movements`; `db pull` | BD |
| 10.6 | Migración: `tbl_sales`, `tbl_sale_lines`, `tbl_sale_payments`; `SALE` y `SALE_RETURN` en el `CHECK` de movimientos; `db pull` | BD |
| 10.7 | Migración: `tbl_invoice_resolutions`, `tbl_electronic_documents`, `tbl_credit_notes`, `tbl_credit_note_lines`, `tbl_billing_settings`; `db pull` | BD |
| 10.8 | Migración: páginas y permisos 500–549 con la matriz del ADR | BD + seed |
| 10.9 | `TURNO_CAJA`, `VENTA` y `RESOLUCION_FACTURACION` en `LOCKABLE` y `LOCK_ORDER`; siete modelos en `CLINIC_SCOPED_MODELS`; ADR-0004 al día | Servidor |
| 10.10 | `common/utils/secrets.utils.js` (AES-256-GCM); `BILLING_SECRETS_KEY` en `.env.template` y en el aprovisionador de desarrollo | Servidor |
| 10.11 | `admin/services` con `defineMaster` y su pantalla con `MasterPage` | Servidor + cliente |
| 10.12 | `salesTerms.js` y `cashSessionsTerms.js`: totales por línea, pagos y cambio, esperado del turno, tope de la nota crédito, sin BD | Servidor |
| 10.13 | `billing/billingSettings`: datos fiscales y modo de documento | Servidor |
| 10.14 | `billing/billingSettings`: resoluciones (crear, inactivar, avisos de rango y vigencia); proveedor y credenciales cifradas, prueba de conexión | Servidor |
| 10.15 | `billing/cashSessions`: abrir, turno abierto propio, ingresos y egresos | Servidor |
| 10.16 | `billing/cashSessions`: cerrar con arqueo, cierre ajeno, listar, PDF del cierre | Servidor |
| 10.17 | `billing/sales`: crear, editar y descartar abiertas; sugerencias de atenciones sin cobrar | Servidor |
| 10.18 | Numeración bajo bloqueo (recibo interno y resolución), función con `tx` | Servidor |
| 10.19 | `billing/sales`: confirmar (pagos, totales, `SALE` con las funciones del inventario, número, documento `PENDING`) | Servidor |
| 10.20 | Puerto `electronicInvoicing.service.js` y `providers/simulated.adapter.js` | Servidor |
| 10.21 | `billing/electronicDocuments`: envío después del commit, estado, reenvío manual | Servidor |
| 10.22 | `server/src/cron/` y job de reintento con `node-cron` (dependencia nueva, si Juan la aprueba) | Servidor |
| 10.23 | `billing/sales`: nota crédito total o parcial, `SALE_RETURN`, reembolso desde el turno | Servidor |
| 10.24 | Datos fiscales del propietario en su ficha y en la venta | Servidor + cliente |
| 10.25 | Adaptador del proveedor elegido contra su ambiente de pruebas (espera las decisiones A, B y C de Juan) | Servidor |
| 10.26 | Pantalla Caja: abrir turno, ingresos y egresos, cierre con arqueo | Cliente |
| 10.27 | Pantalla Ventas: lista y nueva venta (comprador, sugerencias, líneas, pagos) | Cliente |
| 10.28 | Detalle de la venta: documento, estado, PDF y XML, reenviar, nota crédito | Cliente |
| 10.29 | Pantalla Facturación (datos fiscales, resoluciones, proveedor); IVA en el diálogo de producto | Cliente |
| 10.30 | Botón "Cobrar" en la ficha de la mascota y en la cita atendida; indicadores en el inicio | Cliente |
| 10.31 | Aislamiento entre clínicas de los endpoints nuevos; recorrido e2e de caja con el proveedor simulado | Tests + CI |
| 10.32 | Documentación: invariantes, `ARCHITECTURE` (primera integración), `PROJECT_STATE`, ADR-0017 a *Aceptado*, carpeta del cambio | Docs |

Orden: 10.1 → 10.10, luego el servidor (10.11 → 10.24), después el cliente (10.26 → 10.30). 10.25 entra cuando Juan elija el proveedor; hasta entonces todo corre con el simulado. 10.31 crece con cada ficha del servidor.

### Fase 11: recordatorios, historial legible, horarios y carga desde Excel (ADR-0018, ADR-0019 y dos cambios) — terminada el 2026-12-25 con el canal simulado (falta la ficha 11.27)

Sale de la revisión de faltantes por módulo del 2026-12-24: lo primero de cada lista. Juan pidió armar el plan ("Sí, arma el plan", 2026-12-24). Juan la aprobó el 2026-12-25 con horario laboral obligatorio y festivos de Colombia. Cuatro bloques en este orden, del más chico al más grande; cada bloque termina con lint, tests, aislamiento y e2e en verde.

**Bloque A: historial de cambios legible** ([propuesta](../engineering/adr/0009-clinicalRecords/2026-12-24-historial-legible/propuesta.md), sin BD).

| # | Ficha | Capa |
| --- | --- | --- |
| 11.1 | `common/services/auditDisplay.service.js` con `describeChanges` (nombres de mascota, veterinario, vacuna, lote y consulta; tipo de fecha) y sus tests | Servidor |
| 11.2 | Usarla en `getClinicalRecord`; test del service | Servidor |
| 11.3 | `changeValue` con el texto del servidor y `fDateTime` / `fDateOnly` según el tipo; test | Cliente |
| 11.4 | Prueba e2e del historial legible; cerrar la deuda; `REUSE_CATALOG` | Tests + docs |

**Bloque B: horario de atención y disponibilidad** ([ADR-0019](../engineering/adr/0019-schedules.md)).

| # | Ficha | Capa |
| --- | --- | --- |
| 11.5 | Migración: `tbl_clinic_hours`, `tbl_clinic_closures`, `tbl_vet_hours`, `tbl_vet_absences`, `apt_outside_hours`, `cli_hours_reviewed_at`; horario inicial de las clínicas existentes (y de las que cree la plataforma); modelos en `CLINIC_SCOPED_MODELS`; permisos 307 y 320–329 en los perfiles de cada clínica; ampliar DEC-043 (prefijos `chr`, `ccl`, `vhr`, `vab`; rango 320–329); `db pull` | BD |
| 11.6 | `common/utils/colombianHolidays.utils.js` (18 festivos por año, Ley 51 de 1983 y Pascua) y `schedulesTerms.js`: tramos sin cruces, si una cita cabe, día festivo, huecos en pasos de 15 minutos; sin BD | Servidor |
| 11.7 | `clinical/schedules`: horario semanal y cierres de la clínica (bloqueo `CLINICA`) | Servidor |
| 11.8 | `clinical/schedules`: horario y ausencias de un veterinario (bloqueo `USUARIO`; propio u otro según permiso); citas que quedan fuera | Servidor |
| 11.9 | `assertWithinSchedule` en agendar, reprogramar y cerrar consulta con control; marca "fuera de horario"; `list_free_slots` | Servidor |
| 11.10 | Pantalla Horarios | Cliente |
| 11.11 | Calendario con horas cerradas y ausencias sombreadas; huecos sugeridos y casilla "Fuera de horario" en el diálogo de la cita | Cliente |
| 11.12 | Aislamiento de los endpoints nuevos; recorrido e2e de horarios | Tests + CI |

**Bloque C: carga inicial del inventario desde Excel** ([propuesta](../engineering/adr/0016-inventory/2026-12-24-carga-excel/propuesta.md)).

| # | Ficha | Capa |
| --- | --- | --- |
| 11.13 | Instalar `exceljs` en el servidor; migración del permiso 415 | Servidor + BD |
| 11.14 | Alta de entrada que acepta un `tx` (sin cambio de comportamiento) | Servidor |
| 11.15 | Plantilla descargable | Servidor |
| 11.16 | Lectura y validación por fila (`inventoryImportTerms.js`, sin BD) | Servidor |
| 11.17 | Vista previa y confirmación con idempotencia | Servidor |
| 11.18 | Diálogo "Cargar desde Excel" en Entradas | Cliente |
| 11.19 | Aislamiento y recorrido e2e de la carga | Tests + CI |

**Bloque D: recordatorios al propietario** ([ADR-0018](../engineering/adr/0018-reminders.md)), con el canal simulado.

| # | Ficha | Capa |
| --- | --- | --- |
| 11.20 | Migración: `tbl_reminder_settings`, `tbl_reminders` (con su `UNIQUE`); modelos en `CLINIC_SCOPED_MODELS`; permisos 310–319; ampliar DEC-043 (prefijos `rem`, `rst`; rango 310–319); `MESSAGING_SECRETS_KEY` en `.env.template` y en el aprovisionador; `db pull` | BD + servidor |
| 11.21 | `remindersTerms.js`: qué avisos vencen, ventana de envío, canal según el consentimiento, textos con variables; sin BD | Servidor |
| 11.22 | Puerto `channels.js` y `simulatedChannel.js` (acepta, rechaza o falla según las credenciales de prueba) | Servidor |
| 11.23 | Configuración: leer y guardar, credenciales cifradas, prueba de envío | Servidor |
| 11.24 | Crear los avisos vencidos de una clínica y enviarlos después del commit, con hasta 3 intentos | Servidor |
| 11.25 | Tarea `reminders-dispatch` cada 15 minutos (`CRON_REMINDERS`) | Servidor |
| 11.26 | Cancelar el aviso pendiente al reprogramar, cancelar o atender una cita; listado, reenviar y no enviar | Servidor |
| 11.27 | Adaptadores reales del canal y el proveedor elegidos (espera las preguntas A, B y C de ADR-0018) | Servidor |
| 11.28 | Pantalla Recordatorios y sección de configuración en la clínica | Cliente |
| 11.29 | Estado del aviso en el detalle de la cita y en la ficha de la mascota; fallidos en el inicio | Cliente |
| 11.30 | Aislamiento de los endpoints nuevos; recorrido e2e con el canal simulado | Tests + CI |
| 11.31 | Documentación: invariantes DOM-27 a DOM-29, `ARCHITECTURE` (integración y tarea nuevas), `PROJECT_STATE`, ADR-0018 y ADR-0019 a *Aceptado*, carpetas de los cambios | Docs |

Orden: A → B → C → D. 11.27 entra cuando Juan elija canal y proveedor; hasta entonces todo corre con el simulado. Las fichas de aislamiento crecen con cada ficha del servidor de su bloque.

### Fase 12: desparasitación, carnet en PDF, sala de espera y adjuntos (ADR-0020, ADR-0021, ADR-0022 y un cambio) — terminada el 2026-12-25

Juan pidió armarla ("Arma la fase 12", 2026-12-25) sobre la propuesta de lo que una clínica usa todos los días. Juan la aprobó tal cual el 2026-12-25 ("Aprobar así", decisión 14). Cuatro bloques en este orden; cada bloque termina con lint, tests, aislamiento y e2e en verde. El carnet va después de la desparasitación porque la incluye; la foto de la mascota llega al carnet y a la sala en el bloque D.

**Bloque A: desparasitación** ([ADR-0021](../engineering/adr/0021-dewormings.md)) — terminado el 2026-12-25. Reporte en [`engineering/adr/0021-dewormings/2026-12-25-alta/`](../engineering/adr/0021-dewormings/2026-12-25-alta/01-implementacion.md).

| # | Ficha | Capa |
| --- | --- | --- |
| 12.1 | Migración: `tbl_dewormings`; `DEWORMING` en los `CHECK` de tipo de registro, de servicio y de cita; `DEWORMING` y `DEWORMING_VOID` en el de movimientos; `DEWORMING_DUE` en el de recordatorios; `cli_deworm_internal_days` y `cli_deworm_external_days`; permisos 260–264 en los perfiles de cada clínica; ampliar DEC-043 (prefijo `dwm`, rango 260–269); `db pull` | BD |
| 12.2 | `dewormingsTerms.js`: próxima fecha por tipo, producto del inventario o escrito, cantidad con 2 decimales; sin BD | Servidor |
| 12.3 | `clinical/dewormings`: crear y editar abierta (registro del Auxiliar; guardar y cerrar en un paso si registra el responsable); `preview_next_date` | Servidor |
| 12.4 | Cerrar con descuento `DEWORMING` bajo `REGISTRO_CLINICO → PRODUCTO`; corregir; anular con `DEWORMING_VOID` | Servidor |
| 12.5 | Recordatorio `DEWORMING_DUE`; desparasitación cobrable en la caja; cita de tipo desparasitación que al atenderse la crea | Servidor |
| 12.6 | Días de desparasitación en Datos de la clínica | Servidor + cliente |
| 12.7 | Diálogo de desparasitación y sección en la ficha de la mascota; tipo nuevo en la cita y en servicios | Cliente |
| 12.8 | Aislamiento de los endpoints nuevos; recorrido e2e (registrar, cerrar con lote, recordatorio simulado) | Tests + CI |

**Bloque B: carnet de vacunas y desparasitación en PDF** ([propuesta](../engineering/adr/0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md)) — terminado el 2026-12-25. Reporte en [`engineering/adr/0011-vaccinations/2026-12-25-carnet-pdf/`](../engineering/adr/0011-vaccinations/2026-12-25-carnet-pdf/01-implementacion.md).

| # | Ficha | Capa |
| --- | --- | --- |
| 12.9 | Migración del permiso 245 en los perfiles de cada clínica | BD |
| 12.10 | `renderVaccinationCardPdf` en `pdf.service.js` (encabezado de la clínica, mascota, propietario, dos tablas que repiten encabezado por página) y sus tests | Servidor |
| 12.11 | `get_vaccination_card_pdf`: vacunas y desparasitaciones cerradas, sin anuladas, con "corregida el …" | Servidor |
| 12.12 | Botón "Carnet en PDF" en la ficha; aislamiento; e2e que lo descarga | Cliente + tests |

**Bloque C: sala de espera** ([ADR-0022](../engineering/adr/0022-waitingRoom.md)) — terminado el 2026-12-25. Reporte en [`engineering/adr/0022-waitingRoom/2026-12-25-alta/`](../engineering/adr/0022-waitingRoom/2026-12-25-alta/01-implementacion.md).

| # | Ficha | Capa |
| --- | --- | --- |
| 12.13 | Migración: `apt_arrived_at`, `apt_walk_in`, `apt_urgent` e índice en `tbl_appointments`; `ARRIVED` y las acciones `CHECK_IN`, `UNDO_CHECK_IN`, `URGENT` en los `CHECK`; permiso 308 y página 309; DOM-06 ajustada; `db pull` | BD |
| 12.14 | `appointmentsTerms.js`: transiciones nuevas y "en atención" deducido del registro; sin BD | Servidor |
| 12.15 | Llegó, deshacer y urgente; atender y cancelar desde `ARRIVED`; cancelar el recordatorio pendiente al llegar | Servidor |
| 12.16 | Llegó sin cita (sin validar horario ni cruces) y `list_waiting_room` del día | Servidor |
| 12.17 | Pantalla Sala de espera (cuatro columnas, pestañas en el celular, cada 30 segundos); botón "Llegó" en la cita; tarjeta en el inicio | Cliente |
| 12.18 | Aislamiento de las acciones nuevas; recorrido e2e de la sala | Tests + CI |

**Bloque D: adjuntos y foto de la mascota** ([ADR-0020](../engineering/adr/0020-attachments.md)) — terminado el 2026-12-25. Reporte en [`engineering/adr/0020-attachments/2026-12-25-alta/`](../engineering/adr/0020-attachments/2026-12-25-alta/01-implementacion.md). Sigue abierta la pregunta C (cobrar o limitar el espacio por clínica).

| # | Ficha | Capa |
| --- | --- | --- |
| 12.19 | Instalar `multer` (pregunta B); `FILES_DIR` en `.env.template` y en el aprovisionador; `server/storage/` en `.gitignore`; DEC-049 (almacenamiento de archivos) | Servidor + infra |
| 12.20 | Migración: `tbl_attachments`, `att_id_photo` en `tbl_pets`, `ATTACH` y `DETACH` en el historial del registro, permisos 270–272; modelo en `CLINIC_SCOPED_MODELS`; ampliar DEC-043 (prefijo `att`, rango 270–279); `db pull` | BD |
| 12.21 | `fileStorage.service.js` (puerto y adaptador de disco: temporal, final, leer, borrar, ruta dentro de `FILES_DIR`) y `attachmentsTerms.js` (tipo por contenido, límites) | Servidor |
| 12.22 | `upload.middleware.js` y subir: orden de escritura, línea `ATTACH`, tope de 20, idempotencia | Servidor |
| 12.23 | Listar, descargar con `nosniff` y `sandbox`, anular con motivo y línea `DETACH` | Servidor |
| 12.24 | Foto de la mascota (`save_pet_photo`, anula la anterior); tarea `attachments-cleanup` | Servidor |
| 12.25 | `resizeImage`, `useAuthorizedFile`, `FileDropzone` y `AttachmentGallery` en `REUSE_CATALOG` | Cliente |
| 12.26 | Sección Adjuntos en consulta, vacunación y desparasitación; pestaña Archivos en la ficha | Cliente |
| 12.27 | Foto en la ficha, los listados, la sala de espera y el carnet; espacio usado por clínica en la plataforma | Cliente + servidor |
| 12.28 | Aislamiento de los endpoints nuevos; recorrido e2e (foto y PDF, ver, anular, otra clínica) | Tests + CI |
| 12.29 | Documentación: invariantes DOM-30 a DOM-32 y DOM-06, `ARCHITECTURE` (almacenamiento y tarea nueva), README (respaldo de `FILES_DIR`), `PROJECT_STATE`, ADR a *Aceptado*, carpetas de los cambios | Docs |

Orden: A → B → C → D. Juan aprobó `multer` (pregunta B). Las fichas de aislamiento crecen con cada ficha del servidor de su bloque.

### Fase 13: bandeja de WhatsApp (ADR-0023) — terminada el 2026-12-26 con el proveedor simulado

Juan pidió contestar los mensajes de WhatsApp desde la aplicación (2026-12-25) y aprobó tal cual los valores por defecto de [ADR-0023](../engineering/adr/0023-conversations.md) ("Aprobar así", 2026-12-26). 16 fichas en cuatro bloques, en el [desglose](../engineering/adr/0023-conversations/2026-12-26-alta/desglose.md): (A) tablas, permisos 330–333, cuenta de WhatsApp y proveedor simulado; (B) webhook firmado y recepción; (C) bandeja en el servidor y en pantalla; (D) recordatorios por la cuenta de la clínica, recorrido e2e y documentación. Reporte en [`01-implementacion.md`](../engineering/adr/0023-conversations/2026-12-26-alta/01-implementacion.md). El adaptador real de Meta espera las preguntas A a D (proveedor, quién paga, número, despliegue HTTPS) y el trámite de Tech Provider.

### Después de la v1

Cirugía, laboratorio y otros tipos de registro, certificados en PDF, recordatorios por SMS y confirmación de citas respondiendo el mensaje, agenda en línea, informes y exportables, hospitalización.

## 5. Cómo se programa cada fase

1. Juan aprueba el ADR de la fase (y la spec de workflow cuando aplica).
2. La sesión principal escribe el desglose con fichas de máximo 3 archivos y unas 150 líneas, con nombres, tablas, `per_id`, mensajes y archivo de referencia concretos.
3. El `implementador` hace cada ficha en orden (BD → servidor → cliente → docs) con sus tests unitarios.
4. El `verificador-funcional` prueba lo integrado en `npm run qa`: caso válido, inválido, sin permiso, id de otra clínica, reintento con la misma clave y concurrencia cuando hay bloqueo.
5. Se marca el cambio *Terminado* en el ADR y se actualiza [`PROJECT_STATE`](../engineering/PROJECT_STATE.md).

Módulo de referencia para copiar la forma: `security/profiles` (servidor y cliente).
