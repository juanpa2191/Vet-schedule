# ADR-0005: Clínica, personal y alcance de datos

## Estado

`Aceptado` el 2026-12-19 e implementado. Decidido por defecto, a la espera de que Juan lo cambie si quiere: una sola clínica y la matriz de permisos de abajo.

## Fecha

2026-12-19

## Contexto

La app es la historia clínica de una clínica veterinaria. El alcance de la v1 lo confirmó Juan el 2026-12-18 (documento "App veterinaria: módulos de la v1 y modelo de datos"): clínica y usuarios con tres roles (administrador, veterinario, auxiliar), propietarios con consentimiento de datos, mascotas, consulta, vacunación, fórmula médica, agenda básica y catálogos mínimos. Referencia de producto: OkVet.

Ese documento pide además que todas las tablas lleven el id de la clínica "aunque se arranque con una sola", y que la fórmula médica salga con la firma y la tarjeta profesional del veterinario.

## Problema

1. Cuántas clínicas atiende la v1 y cómo se separan sus datos.
2. Cómo se representan los tres roles sobre el modelo de permisos de la plantilla.
3. Dónde viven los datos profesionales del veterinario (tarjeta profesional y firma).

## Estado actual

**CONFIRMADO** en el código de la plantilla: no es multi-tenant. Hay usuarios (`tbl_users`), perfiles (`tbl_profiles`), permisos por perfil con excepciones por usuario ([ADR-0003](0003-autorizacion-permisos.md), [DEC-026](../decisiones/DEC-026-permisos-usuario-conceder-negar.md)) y un perfil administrador sembrado. No hay tabla de clínica, ni datos profesionales, ni almacenamiento de archivos.

## Decisión

1. **Una sola clínica en la v1**, en `tbl_clinics` (prefijo `cli`), con una fila sembrada. Módulo `admin/clinicSettings`: ver y editar los datos de la clínica (nombre, NIT, dirección, ciudad, teléfono, correo, zona horaria IANA, por defecto `America/Bogota`). Sin crear ni eliminar clínicas en la v1.
2. **Alcance por clínica desde el primer día** (lo pide el alcance aprobado): `cli_id NOT NULL` con FK en las **raíces** del dominio (`tbl_users`, `tbl_owners`, `tbl_pets`, `tbl_clinical_records`, `tbl_appointments`, `tbl_vaccines`). Los hijos no lo repiten: lo heredan del padre.
   - El servidor resuelve la clínica desde la sesión (`req.user`, el usuario pertenece a una clínica) y la suma a toda consulta. El cliente **nunca** envía `cliId`.
   - Fuera del alcance se responde **404** ([`SECURITY_STANDARD`](../standards/SECURITY_STANDARD.md), regla 5; [ADR-0003](0003-autorizacion-permisos.md), decisión 13).
   - Un test guardián comprueba que ningún service del área `clinical` consulte sin el filtro de clínica.
   - Las relaciones entre raíces que deben ser de la misma clínica usan FK compuestas (`(cli_id, own_id)` → `UNIQUE (cli_id, own_id)` del propietario) ([`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md), regla 10).
3. **Los tres roles son perfiles sembrados**, no un campo `rol`: `Administrador` (ya existe), `Veterinario` y `Auxiliar`, cada uno con sus permisos por defecto (matriz abajo). Los "privilegios finos" que el alcance dejaba para después ya los da la plantilla: perfiles nuevos y excepciones por usuario.
4. **Datos profesionales en el usuario:** `use_professional_card varchar(30) NULL` en `tbl_users` (migración `ALTER TABLE`). Se edita desde `security/users`.
5. **Firma del veterinario en una tabla aparte**, `tbl_user_signatures` (prefijo `usg`): una fila por usuario, imagen PNG o JPEG de hasta 200 KB en `MEDIUMBLOB`, con su tipo MIME y tamaño. Aparte de `tbl_users` para que los listados de usuarios no carguen la imagen. Se sube desde la ficha del usuario (permiso `security.users.edit`) y se sirve solo al generar la fórmula.
6. **Unidades fijas:** peso en kg y temperatura en °C. El documento de alcance proponía unidades configurables por clínica; para una clínica en Colombia no hacen falta y se dejan fuera de la v1.

### Matriz de permisos por defecto

| Funcionalidad | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| Datos de la clínica (ver / editar) | ✔ / ✔ | ✔ / — | ✔ / — |
| Usuarios, perfiles y permisos | ✔ | — | — |
| Catálogos (ver / gestionar) | ✔ / ✔ | ✔ / — | ✔ / — |
| Propietarios y mascotas (ver, crear, editar) | ✔ | ✔ | ✔ |
| Propietarios y mascotas (desactivar, eliminar) | ✔ | — | — |
| Consulta (crear, editar abierta, cerrar, corregir) | ✔ | ✔ | — (solo ver) |
| Vacunación (registrar) | ✔ | ✔ | ✔ |
| Fórmula médica (crear, cerrar, imprimir) | ✔ | ✔ | — (solo ver e imprimir) |
| Anular un registro clínico | ✔ | ✔ | — |
| Agenda (ver, agendar, confirmar, cancelar, marcar no asistió) | ✔ | ✔ | ✔ |

Cerrar o corregir un registro clínico exige, además del permiso, ser el veterinario responsable con tarjeta profesional ([ADR-0009](0009-clinicalRecords.md)). Esta matriz es el **valor por defecto** (2026-12-19) hasta que Juan la cambie. Hoy los perfiles Veterinario y Auxiliar tienen solo *ver inicio* y *ver los datos de la clínica*; cada fase les suma los permisos de su módulo según la matriz.

## Justificación

- El alcance aprobado pide el id de clínica en las tablas para no rehacer el modelo si la app crece a varias clínicas. Ponerlo solo en las raíces da esa protección con menos columnas y sin riesgo de que un hijo diga una clínica distinta a la de su padre.
- Los roles como perfiles reutilizan todo lo que la plantilla ya trae y probó (permisos efectivos en cada petición, menú por permisos, bitácora de asignaciones).
- La firma en BD evita decidir ahora dónde se guardan archivos (los adjuntos quedaron fuera de la v1): es una imagen pequeña por veterinario, y entra en el respaldo de la BD.

## Alternativas consideradas

### Sin `cli_id` (una clínica implícita)

Es lo más simple y lo que la plantilla trae. Se descarta porque el alcance aprobado pide preparar el modelo para varias clínicas, y agregar el alcance después obliga a migrar todas las tablas y revisar todos los services.

### `cli_id` en todas las tablas, hijos incluidos

Lo proponía el documento de alcance. Más columnas e índices, y un hijo podría quedar con una clínica distinta a la de su padre si no se agregan FK compuestas en cada nivel.

### Campo `rol` fijo en el usuario

Más simple de leer, pero duplica el modelo de perfiles y deja sin uso las excepciones por usuario.

### Firma en el sistema de archivos

Obliga a decidir carpeta, respaldo y permisos del disco ahora. Se reconsidera cuando lleguen los adjuntos.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinics ||--o{ tbl_users : "cli_id"
  tbl_users ||--o| tbl_user_signatures : "use_id"
  tbl_profiles ||--o{ tbl_users : "pro_id"
```

## Reglas de negocio

- Una clínica activa en la v1; su fila no se elimina.
- La zona horaria de la clínica se usa para mostrar fechas y para decidir "hoy" en la agenda; la BD sigue en UTC ([DEC-009](../decisiones/DEC-009-zona-horaria-utc.md)).

## Seguridad

- La clínica sale de la sesión, nunca de la petición. Un id de otra clínica responde 404.
- La imagen de la firma se valida por contenido (cabecera PNG o JPEG), no por la extensión, y nunca se sirve como descarga directa por URL.

## Autorización

Permisos nuevos en el rango 100–109: `admin.clinicSettings.view` (100) y `admin.clinicSettings.edit` (101), en el grupo de menú "Administración" (páginas 100 y 101). La firma usa `security.users.edit`.

## Auditoría

Cambios en los datos de la clínica, en la tarjeta profesional y en la firma: bitácora funcional (la firma como "imagen cambiada", sin el contenido).

## Validaciones

NIT con dígito de verificación; zona horaria contra la lista IANA; tarjeta profesional texto de hasta 30 caracteres; firma PNG o JPEG de hasta 200 KB.

## Integridad de datos

`cli_id NOT NULL` con FK en las raíces; FK compuestas entre raíces de la misma clínica; `UNIQUE (use_id)` en `tbl_user_signatures`.

## Transacciones

Editar la clínica bloquea su fila (`CLINICA`, primera en `LOCK_ORDER`, ver [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)).

## Consecuencias

### Positivas

- La app queda lista para crecer a varias clínicas sin rehacer tablas.
- Roles y permisos sin código nuevo de autorización.

### Negativas

- Toda consulta del área `clinical` lleva el filtro de clínica, y un test guardián que lo vigila.
- La primera migración toca `tbl_users`, una tabla base de la plantilla.

## Riesgos

- Olvidar el filtro de clínica en un service: lo cubre el test guardián.
- Imágenes de firma grandes en el respaldo: tope de 200 KB.

## Impacto técnico

### Frontend

Pantalla de datos de la clínica; campos de tarjeta profesional y firma en el diálogo de usuario.

### Backend

`admin/clinicSettings`; resolución de `cliId` en `verifyToken` o en un middleware de alcance; ampliación de `security/users`.

### Base de datos

`tbl_clinics`, `tbl_user_signatures`, `ALTER TABLE tbl_users` (`cli_id`, `use_professional_card`), semilla de la clínica y de los perfiles Veterinario y Auxiliar.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Clínica | No existe | `tbl_clinics` con una fila | Migración y módulo |
| Alcance | Sin alcance | `cli_id` en raíces, resuelto desde la sesión | Middleware, guardián, FK |
| Roles | Solo Administrador | Tres perfiles sembrados | Semilla |
| Datos profesionales | No existen | Tarjeta y firma | Migraciones y UI de usuarios |

## Brechas identificadas

- Registro de varias clínicas (alta de clínica, usuario en varias clínicas): fuera de la v1.

## Plan de implementación

Fase 1 de [`docs/plan-v1.md`](../../docs/plan-v1.md), terminada el 2026-12-19.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: clínica, alcance por clínica, perfiles, tarjeta profesional y firma | [`0005-clinicSettings/2026-12-19-alta/`](0005-clinicSettings/2026-12-19-alta/01-implementacion.md) | Terminado (verificado en vivo por la API; sin prueba en navegador) |

## ADR relacionados

[ADR-0003](0003-autorizacion-permisos.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0009](0009-clinicalRecords.md), [ADR-0012](0012-prescriptions.md).

## Referencias

Documento "App veterinaria: módulos de la v1 y modelo de datos" (2026-12-17, alcance confirmado el 2026-12-18).
