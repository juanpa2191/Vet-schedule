# DEC-009 — La base de datos trabaja en UTC; la hora local se aplica al mostrar

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

El adapter de Prisma escribe y lee fechas como UTC, pero la sesión MySQL estaba en la zona del sistema: desfase real de horas en sesiones, bloqueos y códigos. `TZ` en Node no lo arregla: el adapter lo ignora.

## Decisión

- **La conexión de Prisma fija la sesión MySQL en UTC** (`timezone=+00:00` en `prismaClient.js`).
- El gestor de procesos (PM2) fija `TZ` a la zona local **solo** para el proceso Node (logs).
- El backend entrega fechas en UTC (ISO). Quien las muestra las convierte a hora local (`fDateTime` en el cliente; Winston con la zona local en el log).
- Una fecha sin hora (`AAAA-MM-DD`) se trata como texto y se formatea sin pasar por `Date` local.

## Descartado

- **Solo `TZ`:** no toca la sesión MySQL.
- **Corregir datos restando horas:** no se puede correr dos veces sin dañar datos; si hace falta, se vacían datos transitorios.

## Qué implica

- Nunca quitar la opción `timezone` de `prismaClient.js`.
