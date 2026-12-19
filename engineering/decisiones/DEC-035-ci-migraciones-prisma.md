# DEC-035 — El CI arma la BD con las migraciones y comprueba `schema.prisma`

**Tipo:** Obligatoria · Base · **ADR:** — (infraestructura)

## Contexto

`schema.prisma` se obtiene con `prisma db pull` y la fuente de verdad son las migraciones SQL. Nada comprobaba que coincidieran, ni que las migraciones se pudieran aplicar sobre una BD nueva.

## Decisión

- **Job "Base de datos"** en `.github/workflows/ci.yml`:
  1. Levanta un **MySQL 8.0 temporal y vacío** como servicio del job. El CI no tiene credenciales de desarrollo ni de producción.
  2. Aplica `bdtemplate.sql` y todas las migraciones en orden numérico, como una instalación nueva. Una que falle detiene el job y queda marcada.
  3. Comprueba con `.github/scripts/prisma-drift.mjs` que `schema.prisma` describa esa BD.
- **`prisma-drift.mjs`** usa `prisma migrate diff --script` (solo lectura). Descarta las FK que Prisma quiere recrear idénticas salvo `NO ACTION` ↔ `RESTRICT` (en InnoDB son la misma regla), verificando contra `information_schema` columnas y tabla destino. **Cualquier otra diferencia falla** y muestra el SQL que la explica. Sirve también contra la BD de desarrollo.
- **El job falla si:** una migración no aplica sobre una BD nueva; se agregó una migración sin `db pull`; o `schema.prisma` se editó sin migración.

## Descartado

- **`migrate diff --exit-code` sin filtro:** falla siempre por las FK que solo difieren en el nombre de la regla.
- **`prisma migrate`, `migrate dev`, `migrate reset`, `db push`:** el proyecto no los usa, y los tres últimos pueden borrar datos.

## Qué implica

- **Columna nueva:** migración, aplicarla en desarrollo, `db pull` y `prisma generate`, en el mismo commit que el código.
- **Eliminar una columna:** primero el código que ya no la usa; en otro despliegue, la migración y `db pull`.
- En producción nunca `db pull` ni `migrate`: se aplican las migraciones pendientes con respaldo previo y se despliega el código.
