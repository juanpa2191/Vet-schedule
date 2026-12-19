# ADR-0007: Propietarios y consentimiento de datos

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios").

## Fecha

2026-12-19

## Contexto

El propietario (tutor) es la puerta de entrada: toda mascota tiene uno. Sus datos son datos personales y la Ley 1581 de 2012 pide una autorización para tratarlos. El alcance aprobado pide guardar esa autorización y, desde la v1, los canales por los que el propietario acepta que lo contacten (correo, SMS, WhatsApp), para conectar los recordatorios después sin cambiar el modelo.

## Problema

Qué datos del propietario se guardan, cómo se identifica sin duplicados y cómo queda la evidencia del consentimiento.

## Estado actual

No existe.

## Decisión

1. **Módulo `clinical/owners`**, nivel 2 (CRUD complejo: colección hija de consentimientos, eliminación bloqueada por mascotas, auditoría funcional del consentimiento). Tabla `tbl_owners` (prefijo `own`), raíz con `cli_id`.
2. **Campos:** tipo de documento (`own_document_type`: `CC`, `NIT`, `CE`, `PAS`, `TI`, `OTHER`, con `CHECK`), número, nombre o razón social, móvil con indicativo (formato E.164), correo (opcional), teléfono fijo, dirección, ciudad, contacto autorizado y su teléfono, y `sta_id`.
3. **Documento único por clínica** entre no eliminados: `UNIQUE (cli_id, own_document_type, own_document_number_active)`. Un duplicado responde con el propietario existente para que la pantalla ofrezca abrirlo ([DEC-036](../decisiones/DEC-036-mensajes-duplicado-unique.md)).
4. **Consentimiento en su propia tabla, solo de inserción:** `tbl_data_consents` (prefijo `dco`): `own_id`, versión de la política, fecha de aceptación, cómo se obtuvo (`dco_method`: `PAPER_SIGNED`, `DIGITAL_FORM`, `VERBAL_RECORDED`), canales autorizados (`dco_channel_email`, `dco_channel_sms`, `dco_channel_whatsapp`), y `dco_revoked_at` con su motivo. Cada cambio de canales es una fila nueva; vale la más reciente no revocada.
5. **No se crea un propietario sin consentimiento:** crear el propietario y su primer consentimiento es una sola operación y una sola transacción.
6. **Eliminar** (lógico) solo si no tiene mascotas; con mascotas, se desactiva.
7. **La versión de la política** es una constante del servidor en la v1 (`PRIVACY_POLICY_VERSION`); el texto de la política lo define la clínica con su asesor legal.

## Justificación

- Guardar cada versión aceptada, en vez de una bandera en el propietario, es lo que permite demostrar qué aceptó y cuándo.
- Los canales por consentimiento dejan listos los recordatorios futuros sin otra migración.

## Alternativas consideradas

### Bandera `acepta_datos` en el propietario

Más simple, pero no guarda la historia ni la versión, que es justo la evidencia que se necesita.

### Catálogo de tipos de documento

La plantilla tiene el patrón, pero los tipos colombianos son pocos y estables: un `CHECK` alcanza en la v1.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinics ||--o{ tbl_owners : "cli_id"
  tbl_owners ||--|{ tbl_data_consents : "own_id"
  tbl_owners ||--o{ tbl_pets : "(cli_id, own_id)"
```

## Reglas de negocio

- Todo propietario activo tiene al menos un consentimiento registrado (DOM-04).
- Revocar el consentimiento deja de autorizar el contacto por todos los canales; no borra la historia clínica de sus mascotas (ver Riesgos).

## Seguridad

Datos personales: los listados devuelven solo lo que la pantalla muestra; la búsqueda por documento o nombre es del servidor, con el alcance de la clínica.

## Autorización

Rango 200–209: `clinical.owners.view`, `create`, `edit`, `delete`, `changeStatus`, y `clinical.owners.consent` para registrar o revocar un consentimiento.

## Auditoría

Funcional para el consentimiento (registrar y revocar) y para cambios de documento y nombre; técnica para el resto de los datos de contacto ([ADR-0002](0002-auditoria-trazabilidad.md), decisión 9).

## Validaciones

Número de documento según el tipo (solo dígitos para `CC`, `NIT` con dígito de verificación); móvil obligatorio; correo con formato válido si viene.

## Integridad de datos

`UNIQUE` del documento; FK de consentimiento a propietario; `CHECK` de tipo de documento y de método; `UNIQUE (cli_id, own_id)` para las FK compuestas de mascota.

## Transacciones

Editar o eliminar bloquea `PROPIETARIO`. Crear usa idempotencia por clave ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)).

## Consecuencias

### Positivas

- Evidencia del consentimiento desde el primer registro.
- Recordatorios futuros sin cambiar el modelo.

### Negativas

- El formulario de alta pide el consentimiento: un paso más para la recepción.

## Riesgos

- **Pendiente de validación legal:** cuánto tiempo se conserva la historia clínica, si el titular puede pedir la supresión de sus datos cuando hay historia clínica asociada, y qué evidencia de la autorización es suficiente. El diseño guarda todo y no borra nada hasta tener esa respuesta.

## Impacto técnico

### Frontend

Listado con búsqueda por documento, nombre o móvil; diálogo de alta con el consentimiento; ficha del propietario con sus mascotas.

### Backend

Módulo `clinical/owners` con su operación de alta y la de consentimiento.

### Base de datos

`tbl_owners`, `tbl_data_consents`.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Propietarios | No existen | CRUD con consentimiento | Todo |

## Brechas identificadas

Directorio de propietarios compartido entre clínicas (OkVet lo tiene): fuera de la v1.

## Plan de implementación

Fase 3 de [`docs/plan-v1.md`](../../docs/plan-v1.md), terminada el 2026-12-19.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: propietarios y autorización de datos (Ley 1581) | [`0007-owners/2026-12-19-alta/`](0007-owners/2026-12-19-alta/01-implementacion.md) | Terminado (verificado en vivo por la API; sin prueba en navegador) |

## ADR relacionados

[ADR-0005](0005-clinicSettings.md), [ADR-0008](0008-pets.md).

## Referencias

Ley 1581 de 2012 (protección de datos personales, Colombia).
