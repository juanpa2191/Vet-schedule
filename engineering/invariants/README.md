# Invariantes

Una invariante es una regla que **siempre** debe ser verdad. Mandan sobre la implementación: un cambio que funciona pero rompe una invariante es incorrecto.

| Archivo | Qué cubre | Al adoptar |
| --- | --- | --- |
| [`SYSTEM_INVARIANTS.md`](SYSTEM_INVARIANTS.md) | Acceso a datos, transacciones, listados, bitácora | Base: se verifica cada mecanismo en el proyecto |
| [`SECURITY_INVARIANTS.md`](SECURITY_INVARIANTS.md) | Identidad, permisos, sesiones, secretos | Base: ídem |
| [`DATA_INVARIANTS.md`](DATA_INVARIANTS.md) | Esquema: autoría, eliminación, unicidad, ids estables | Base: ídem |
| [`DOMAIN_INVARIANTS.md`](DOMAIN_INVARIANTS.md) | Reglas del dominio | Vacío: se llena desde los ADR del dominio |

## Formato

Cada invariante tiene un ID estable, el enunciado, su estado, **el mecanismo que la hace cumplir** y la fuente.

- **APLICADA**: hay un mecanismo en el código o en la BD, idealmente con un test.
- **CONVENCIÓN**: se cumple hoy, pero nada lo impide salvo la revisión. Candidata a tener mecanismo.
- **PROPUESTA**: definida en un ADR, sin implementar.

Una invariante sin mecanismo es una intención. Al implementar una propuesta, se cambia su estado y se anota el mecanismo real.

## Dónde se garantiza cada tipo

| Tipo | Mecanismo preferido |
| --- | --- |
| De estructura (unicidad, existencia, implicaciones entre columnas de una fila) | Restricción de BD (`UNIQUE`, `CHECK`, FK, FK compuesta), con su script de verificación |
| De saldo (sumas sobre varias filas) | Bloqueo de la raíz + recálculo y validación en el service al registrar **y** al aprobar; conciliación periódica que reporta |
| De código (cómo se accede a datos, cómo se escriben importes) | Test guardián que recorre el código |
| De seguridad | Middleware + test de regresión |

## Al cambiar código

1. Identificar qué invariantes toca el cambio.
2. Verificar que siguen siendo verdad, con un test cuando se puede.
3. Si una invariante tiene que cambiar, es una decisión de arquitectura: ADR o DEC, con aprobación.
