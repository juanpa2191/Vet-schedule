# Decisiones de arquitectura (ADR)

Un ADR explica una decisión de arquitectura con su contexto, alternativas y consecuencias. Plantilla: [`../templates/ADR_TEMPLATE.md`](../templates/ADR_TEMPLATE.md).

## Cuándo se escribe uno

Cuando la decisión afecta la arquitectura o varios módulos, crea una convención, introduce una dependencia, cambia un patrón, afecta seguridad o datos, o es difícil de revertir. Una regla puntual ya implementada va como ficha DEC ([`../decisiones/`](../decisiones/README.md)), enlazada al ADR del que sale.

## Reglas

- Archivo `NNNN-nombre.md` con el siguiente número libre; el número no se reutiliza.
- Un ADR aceptado no se reescribe para cambiar la decisión: se escribe uno nuevo que lo reemplaza, y el viejo pasa a `Reemplazado por ADR-XXXX`. Las aclaraciones menores se anotan con fecha dentro del ADR, enlazando la ficha DEC que las implementa.
- Cada ADR separa **estado actual** (verificado en el código) de **arquitectura objetivo**, y nombra la brecha.
- Lo que no se pudo determinar se marca "pendiente de validación", nunca se inventa.
- Un ADR de módulo con operaciones críticas agrega las secciones *Concurrencia*, *Fuente de verdad* e *Inmutabilidad*.

## ADR por módulo

Cada módulo del dominio tiene **su** ADR, y junto a él una carpeta con el mismo nombre donde se guarda cada cambio desglosado del módulo: fichas, reportes de implementación y reportes de pruebas funcionales ([`AGENT_ORCHESTRATION`](../AGENT_ORCHESTRATION.md), "Dónde se guarda cada cambio").

```text
adr/
├── 0005-brands.md                       decisiones del módulo
└── 0005-brands/
    ├── 2026-12-01-alta/                 primer cambio: crear el módulo
    │   ├── desglose.md
    │   ├── 01-implementacion.md …
    │   └── qa-1.md
    └── 2027-01-15-filtro-por-pais/      cambios posteriores, cada uno en su carpeta
```

- El ADR guarda las **decisiones** (qué y por qué); la carpeta guarda el **trabajo** (cómo se hizo y cómo se verificó). El ADR no copia el desglose: lo enlaza en su sección "Cambios".
- El nombre del archivo y de la carpeta usa el nombre del módulo como está en el código (camelCase en inglés, DEC-017): `0005-brands`, `0006-purchaseOrders`.
- Los ADR base (0001–0004) también pueden tener carpeta, para los cambios transversales que les tocan.

## ADR base de la plantilla

Transversales, aplican a cualquier dominio. Al adoptar, se aceptan o se reemplazan con un ADR propio.

| ADR | Tema | Estado |
| --- | --- | --- |
| [0001](0001-seguridad-autenticacion.md) | Seguridad y autenticación: JWT corto + sesión en BD, refresh rotado, recuperación, bloqueo de login | Aceptado (base). Abierto: MFA |
| [0002](0002-auditoria-trazabilidad.md) | Auditoría: columnas de autoría con FK, eliminación lógica con evidencia, bitácora en la misma transacción | Aceptado (base) |
| [0003](0003-autorizacion-permisos.md) | Autorización: middleware declarativo, permiso efectivo en cada petición, sin superusuario en código | Aceptado (base) |
| [0004](0004-integridad-transaccional.md) | Integridad: utilidad única de transacción, bloqueo primero y en orden fijo, idempotencia, saldos validados | Aceptado (base), no negociable |

## ADR del dominio

Se numeran desde `0005`. Sugerencia de orden: un ADR por catálogo o módulo, y uno por cada operación crítica o regla de cálculo; los de integridad del dominio enlazan a 0004 y completan su catálogo de operaciones críticas.

| ADR | Tema | Estado |
| --- | --- | --- |
| [0005](0005-clinicSettings.md) | Clínica, personal (tres roles como perfiles, tarjeta y firma) y alcance de datos por clínica | Aceptado (implementado) |
| [0006](0006-veterinaryCatalogs.md) | Catálogos: especies, razas y vacunas; construye `defineMaster` / `MasterPage` | Aceptado (por implementar) |
| [0007](0007-owners.md) | Propietarios y consentimiento de datos (Ley 1581) | Aceptado (por implementar) |
| [0008](0008-pets.md) | Mascotas: número de historia, edad estimada, fallecimiento | Aceptado (por implementar) |
| [0009](0009-clinicalRecords.md) | Historia clínica: registro base + tabla por tipo, abierto → cerrado → anulado, correcciones con motivo | Aceptado (por implementar) |
| [0010](0010-consultations.md) | Consulta: signos vitales, examen por sistemas, cierre que agenda el control | Aceptado (por implementar) |
| [0011](0011-vaccinations.md) | Vacunación con próxima dosis sugerida | Aceptado (por implementar) |
| [0012](0012-prescriptions.md) | Fórmula médica con PDF firmado (`pdfkit`) | Aceptado (por implementar) |
| [0013](0013-appointments.md) | Agenda: estados de la cita y sin cruces por veterinario | Aceptado (por implementar) |
| [0014](0014-domainIds.md) | Ids UUID v7 (`char(36)`) en todas las tablas de datos, también las base; catálogos de código con enteros fijos | Aceptado (implementado) |
| [0015](0015-multiClinic.md) | Varias clínicas: base compartida, filtro central de clínica en Prisma, pruebas de aislamiento, administración de plataforma, perfiles por clínica | Aceptado (implementado) |
| [0016](0016-inventory.md) | Inventario: productos por tipo, lotes con vencimiento, stock calculado desde movimientos, descuento de la vacuna al cerrarla, alertas | Aceptado e implementado |
| [0017](0017-billing.md) | Caja y facturación: servicios cobrables, ventas con IVA incluido, turno de caja con arqueo, recibo interno o factura electrónica por un proveedor con API, notas crédito | Aceptado e implementado (proveedor DIAN simulado) |
| [0018](0018-reminders.md) | Recordatorios al propietario por correo o WhatsApp (citas y próximas vacunas), con consentimiento y canal simulado | Aceptado e implementado con el canal simulado (2026-12-25); el canal real espera a Juan |
| [0019](0019-schedules.md) | Horario de atención de la clínica y disponibilidad de cada veterinario en la agenda, con los festivos de Colombia | Aceptado e implementado (2026-12-25) |
| [0020](0020-attachments.md) | Adjuntos de la historia clínica (fotos, exámenes, documentos) en el disco del servidor y foto de la mascota | Aceptado (2026-12-25), por implementar en la fase 12 |
| [0021](0021-dewormings.md) | Desparasitación interna y externa, con inventario, recordatorio, cobro y cita | Aceptado (2026-12-25), por implementar en la fase 12 |
| [0022](0022-waitingRoom.md) | Sala de espera: estado "En sala", llegada sin cita y "en atención" deducido del registro | Aceptado (2026-12-25), por implementar en la fase 12 |
| [0023](0023-conversations.md) | Bandeja de WhatsApp de la clínica: leer y contestar desde la app, un número por clínica para la bandeja y los recordatorios, con proveedor simulado | Aceptado e implementado (2026-12-26) con el proveedor simulado |
| [0024](0024-visualStandards.md) | Estándares visuales traídos de la plantilla: filtros en el encabezado, tarjetas con semáforo, "+" en desplegables, título sin repetir y captura de decimales | Aceptado (2026-12-29) |

Plan de construcción y orden: [`docs/plan-v1.md`](../../docs/plan-v1.md).
