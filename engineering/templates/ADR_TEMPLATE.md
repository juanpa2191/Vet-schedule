# ADR-NNNN: [Título]

> Plantilla de los ADR de [`engineering/adr/`](../adr/README.md). Archivo `NNNN-nombre-modulo.md` con el siguiente número libre (nunca se reutiliza). Los ADR de módulos con operaciones críticas agregan `Concurrencia`, `Fuente de verdad` e `Inmutabilidad`. Si una sección no aplica: `No aplica.` Si no hay evidencia: `No se encontró evidencia en la implementación actual.`
>
> Se crea un ADR cuando la decisión afecta la arquitectura o varios módulos, crea una convención, introduce una dependencia, cambia un patrón, afecta seguridad o datos, o es difícil de revertir. No para decisiones triviales: esas, si son regla, van como ficha DEC ([`DECISION_TEMPLATE`](DECISION_TEMPLATE.md)).

## Estado

`Propuesto` | `Aceptado` | `Rechazado` | `Obsoleto` | `Reemplazado por ADR-XXXX`

## Fecha

## Contexto

## Problema

## Estado actual

Lo que hace hoy el sistema, verificado en el código.

## Decisión

## Justificación

## Alternativas consideradas

### Alternativa 1

### Alternativa 2

Solo alternativas reales. Si hay una sola realista, se explica por qué.

## Modelo arquitectónico

Diagramas Mermaid cuando ayudan. Solo tablas y relaciones que existen o que el ADR propone explícitamente.

## Reglas de negocio

## Seguridad

## Autorización

## Auditoría

## Validaciones

## Integridad de datos

## Transacciones

## Concurrencia *(operaciones críticas)*

## Fuente de verdad *(operaciones críticas)*

## Inmutabilidad *(operaciones críticas)*

## Consecuencias

### Positivas

### Negativas

## Riesgos

## Impacto técnico

### Frontend

### Backend

### Base de datos

### Infraestructura

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |

## Brechas identificadas

## Plan de implementación

El detalle va en el desglose del cambio (`NNNN-<módulo>/<AAAA-MM-DD>-<cambio>/desglose.md`); aquí, solo el orden general.

## Cambios

Cada cambio desglosado de este módulo, con su carpeta ([`AGENT_ORCHESTRATION`](../AGENT_ORCHESTRATION.md), "Dónde se guarda cada cambio").

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| | | `NNNN-<módulo>/<AAAA-MM-DD>-<cambio>/` | En curso · Terminado (QA aprobado) · Abandonado |

## ADR relacionados

## Referencias
