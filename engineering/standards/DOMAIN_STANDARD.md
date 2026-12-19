# Estándar de dominio

Cómo se representan las reglas de negocio, sea cual sea el dominio. El **qué** de cada regla está en los ADR del módulo; aquí va dónde y cómo se implementa.

## Dónde viven las reglas

| Tipo de regla | Quién la garantiza | Ejemplo |
| --- | --- | --- |
| Validación de interfaz | Cliente (UX) y **además** el esquema del endpoint | Campo obligatorio |
| Regla de negocio | Service, dentro de la transacción y bajo bloqueo | Lo consumido no supera lo disponible |
| Regla de seguridad | Middleware (`requirePermission`) + service | Solo quien tiene permiso aprueba |
| Integridad de datos | Base de datos (FK, `UNIQUE`, `CHECK`) + service | Número único por padre |

Una validación del cliente nunca es suficiente por sí sola.

## Reglas puras aparte

Las reglas que no necesitan la BD (transiciones, cálculos, composición de importes, qué admite cada estado) viven en un archivo `<módulo>Terms.js` sin Prisma, y el service las llama. Se prueban sin mocks y se reutilizan en la vista previa y en el guardado.

## Dinero

[DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md):

- Importes en `DECIMAL(18,2)`, porcentajes en `DECIMAL(5,2)`, razones derivadas en `DECIMAL(9,6)`. Nunca `FLOAT` ni `DOUBLE`.
- `Prisma.Decimal` en el servidor; ni `Number`, ni `parseFloat`, ni `Math` sobre importes. Un test guardián lo vigila.
- Una sola regla de redondeo (medio hacia arriba), en un solo archivo (`money.utils.js`), **por línea antes de sumar**: el total coincide con la suma de lo que se muestra.
- El cliente no calcula importes: los recibe como texto y los formatea sobre el texto.
- Ningún importe calculado se acepta del cliente: el servidor recalcula.
- Un documento que guarda importes calculados guarda también la versión de fórmula con que se calculó.

## Porcentajes y tasas

Entre 0 y 100. Las tasas que dependen de una configuración se capturan y **se congelan** en el documento que las usa: un cambio de configuración posterior no altera lo ya registrado.

## Fechas

La BD y el servidor trabajan en **UTC**; la hora local se aplica al mostrar ([DEC-009](../decisiones/DEC-009-zona-horaria-utc.md)). Las fechas derivadas (fecha fin a partir de inicio y plazo) se calculan en el backend y nunca se capturan; si la pantalla necesita verlas mientras se edita, las pide a un endpoint de vista previa que usa la misma función que el guardado. "Hoy" es la fecha del servidor, no la del navegador.

## Saldos

Se calculan desde los movimientos aprobados, bajo bloqueo; no se guardan como columnas que haya que mantener sincronizadas ([ADR-0004](../adr/0004-integridad-transaccional.md), decisión 6). Si un saldo se materializa por rendimiento, es derivado, se reconcilia con un proceso que **reporta sin corregir**, y nunca es la fuente de verdad.

## Inmutabilidad

Lo que tiene efecto económico o legal, una vez aprobado, no se edita: se anula y se registra de nuevo. Lo que se pueda seguir corrigiendo después de aprobar (un texto, una referencia de pago) se declara campo por campo.

## Configuración en la BD

Un parámetro que el negocio cambia (días de aviso, umbrales) vive en una tabla de reglas con bloqueo y bitácora, no en una variable de entorno. Una variable de entorno es para infraestructura.

## Vocabulario

Cada proyecto mantiene aquí su glosario: término, significado y ADR que lo define. Un término del dominio se usa igual en código, BD, pantallas y documentos.

| Término | Significado | ADR |
| --- | --- | --- |
| Clínica | La veterinaria que usa la app; todos los datos del dominio le pertenecen (`cli_id`) | 0005 |
| Propietario (tutor) | Persona o empresa responsable de la mascota; `owner` en el código | 0007 |
| Consentimiento | Autorización de tratamiento de datos (Ley 1581) con versión de la política y canales autorizados | 0007 |
| Mascota (paciente) | El animal atendido; `pet` en el código | 0008 |
| Número de historia | Consecutivo legible de la mascota dentro de la clínica | 0008 |
| Registro clínico | Cada atención en la historia: consulta, vacunación o fórmula | 0009 |
| Cerrar | Firmar un registro clínico: desde ahí solo se corrige con motivo | 0009 |
| Corregir | Cambiar un registro cerrado, con motivo, dejando el antes y el después | 0009 |
| Anular | Marcar un registro hecho por error; no se borra y guarda su motivo | 0009 |
| Veterinario responsable | Quien firma el registro; necesita tarjeta profesional | 0005, 0009 |
| Próximo control | Fecha de revisión que deja una consulta; al cerrar crea una cita | 0010 |
| Fórmula médica | Prescripción con medicamentos, en PDF con la firma del veterinario | 0012 |
| Cita | Turno de una mascota con un veterinario | 0013 |
