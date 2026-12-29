# Desglose en tareas: [título del cambio]

> Se guarda en `engineering/adr/NNNN-<módulo>/<AAAA-MM-DD>-<cambio>/desglose.md`. Lo escribe quien planifica, después de que la propuesta se aprueba ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), paso 5, "Desglose en tareas"). Cada tarea la puede implementar otra persona u otro modelo más pequeño **sin haber leído la conversación**: todo lo que necesita está en su ficha.
>
> Al copiar esta plantilla a la carpeta del cambio, los enlaces relativos cambian: desde `engineering/adr/NNNN-<módulo>/<AAAA-MM-DD>-<cambio>/`, `engineering/` es `../../../` (por ejemplo `../../../standards/CRUD_STANDARD.md`).

**ADR del módulo:** [ADR-NNNN](../../NNNN-<módulo>.md)
**Propuesta aprobada:** [enlace o resumen en una línea]
**Clasificación:** [CRUD simple · CRUD complejo · workflow · entre módulos · bug · refactor]

## Orden y dependencias

| # | Tarea | Depende de | Capa |
| --- | --- | --- | --- |
| 1 | | — | BD |
| 2 | | 1 | Servidor |
| 3 | | 2 | Cliente |

Tareas sin dependencia entre sí se pueden hacer en paralelo.

---

## Tarea N — [verbo + qué, por ejemplo "Crear la migración de tbl_brands"]

| | |
| --- | --- |
| **Objetivo** | Una frase: qué existe o qué cambia cuando la tarea termina |
| **Archivos que crea o modifica** | Rutas exactas, verificadas (la carpeta padre existe). Máximo 3 de producción, unas 150 líneas nuevas y una sola responsabilidad ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), "Desglose en tareas") |
| **No tocar** | Archivos y comportamientos fuera del alcance |
| **Vista móvil** | (fichas del cliente) Cómo se ve a 360 y 390 px: qué aparece, en qué orden, cuál es la acción principal. Después, qué cambia en tableta y escritorio ([DEC-040](../decisiones/DEC-040-movil-primero.md)) |
| **Reutiliza** | Funciones, hooks y componentes de [`REUSE_CATALOG`](../REUSE_CATALOG.md) que la ficha usa. Si crea algo compartido nuevo: cuál, dónde va, por qué no sirve uno existente, y su fila en el catálogo |
| **Copiar la forma de** | Ruta del archivo de referencia (por ejemplo `server/src/modules/security/profiles/profiles.service.js`) |
| **Reglas que aplican** | Enlaces al estándar, DEC e invariantes concretos (no "seguir engineering/") |
| **Datos concretos** | Nombres de tabla, columnas, permisos (`per_id` y `per_key`), textos de mensajes, rutas de URL: todo lo que la tarea no debe inventar |

**Pasos**

1. …
2. …

**Tests unitarios** (los escribe el implementador)

- `server/test/…/<archivo>.test.js`: casos que debe cubrir (caso feliz, error de negocio, seguridad)

**Escenarios funcionales** (los ejecuta el verificador, no el implementador; omitir si la ficha no tiene comportamiento observable)

- Escenario · pasos · resultado esperado ([`AGENT_ORCHESTRATION`](../AGENT_ORCHESTRATION.md), "Escenarios mínimos")

**Criterios de aceptación**

- [ ] Comportamiento verificable 1 (caso válido)
- [ ] (cliente) Cumple la vista móvil a 360 y 390 px y se amplía bien a 768 y 1440 px
- [ ] Comportamiento verificable 2 (caso inválido o sin permiso)
- [ ] Sin cambios fuera de "Archivos que crea o modifica"

**Verificación**

```bash
cd server && npm run lint && npm test
```

**Entrega:** reporte de implementación en `engineering/adr/NNNN-<módulo>/<cambio>/NN-implementacion.md` ([`AGENT_ORCHESTRATION`](../AGENT_ORCHESTRATION.md), "Formato de los reportes").

**Si la ficha no alcanza:** parar y reportar qué falta. No decidir arquitectura, nombres, permisos ni reglas de negocio que la ficha no da.
