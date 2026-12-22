# Estándar de tests

## Servidor

Jest en ESM puro (`node --experimental-vm-modules node_modules/jest/bin/jest.js`). `cd server && npm test`. `jest.config.js` fija `roots: ["<rootDir>/test"]`.

### Reglas

1. **Carpeta espejo:** `server/test/` replica `server/src/`. El test de `src/modules/x/x.service.js` es `test/modules/x/x.service.test.js`. Nunca un `.test.js` dentro de `src/`. Las rutas del test (mocks e import) apuntan a `src/`.
2. **Unitarios con mocks**, sin BD real. Se mockea con `jest.unstable_mockModule(...)` **antes** del `await import(...)` del archivo bajo prueba (`jest.mock` no funciona en ESM: no hay hoisting).
3. **Transacciones:** el mock de Prisma incluye `...transactionRawMocks()` de `test/helpers/transaction.mock.js` (simula el `SET` y el `FOR UPDATE`), y el mock de `$transaction` pasa una copia del mock (`fn({ ...prismaMock })`), no el mismo objeto.
4. **Mínimo por endpoint nuevo:** caso feliz, error de negocio y el caso de seguridad que aplique (p. ej. "ignora el id ajeno del body").
5. **Mínimo por CRUD:** lo que lista [`CRUD_STANDARD`](CRUD_STANDARD.md), paso 6.
6. **Mínimo por workflow:** lo que lista [`WORKFLOW_STANDARD`](WORKFLOW_STANDARD.md), "Verificación".
7. **Un bug se corrige con un test que lo reproduce primero.**
8. **Nunca** se desactiva, se salta ni se debilita un test para que pase. Si el test está mal, se corrige explicando por qué.
9. **Los errores del driver se prueban con su forma real**: los fixtures de errores de BD (`test/helpers/dbErrors.fixtures.js`) son las formas capturadas contra MySQL, no las documentadas ([DEC-015](../decisiones/DEC-015-reintento-interbloqueo.md)).

### Tests guardianes

Tests que recorren el código y fallan si alguien rompe una regla de arquitectura. No se tocan para dejar pasar una excepción; una excepción legítima va en su lista `ALLOWED` con el motivo. Los listos para copiar están en [`../tooling/`](../tooling/README.md).

| Guardián | Qué impide |
| --- | --- |
| Arquitectura de transacciones (`transaction.service.test.js`) | Importar mysql2, usar `executeQuery`/`getConnection` o llamar a `prisma.$transaction` fuera de la utilidad |
| `importCase.guard.test.js` | Imports con mayúsculas distintas del archivo real, y archivos registrados en git con otras mayúsculas ([DEC-031](../decisiones/DEC-031-mayusculas-nombres-archivo.md)) |
| `floatingPoint.guard.test.js` | `parseFloat`, `toNumber`, `Number`/`Math` sobre importes, y redondeo fuera de `money.utils.js` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)) |
| `decisionReferences.guard.test.js` | Que el código cite una ficha DEC inexistente, retirada o reemplazada sin citar la nueva |
| Constantes contra migraciones | Que `permissions.constants.js`, `status.constants.js` y los `UNIQUE` declarados por los módulos (`main.uniques.js`) no coincidan con las migraciones y el seed |
| `reuseCatalog.guard.test.js` | Que algo compartido (`server/src/common/`, `client/src/{utils,hooks,ui-component,…}`) falte en [`REUSE_CATALOG`](../REUSE_CATALOG.md), o que el catálogo nombre algo que ya no existe; y nombres fuera de patrón: hooks `use<Algo>`, componentes en PascalCase, formateadores `f<Qué>`, reglas `<qué>Rule`, sufijo de capa en el servidor ([`REUSE_CATALOG`](../REUSE_CATALOG.md), "Nombres") |
| Alcance de clínica (`clinicScope.guard.test.js`) | Que un modelo con `cli_id` falte en `CLINIC_SCOPED_MODELS`, que se use `runWithoutClinicScope` fuera de `platform`, el login y el arranque, que un módulo use consultas en crudo o tome `cliId` de la petición ([DEC-045](../decisiones/DEC-045-alcance-clinica-central.md)) |

### Lo que los unitarios no cubren

La concurrencia real, los códigos que devuelve el adapter de MySQL y las migraciones se verifican **en vivo** contra la BD de desarrollo, y el reporte dice cómo se probó. Cuando el cambio lo implementaron varios agentes, las pruebas funcionales las hace un agente distinto en `npm run qa` (BD `<bd>_qa`), con los escenarios mínimos de [`AGENT_ORCHESTRATION`](../AGENT_ORCHESTRATION.md). Las invariantes declaradas en el esquema tienen su script de verificación ([`DATABASE_STANDARD`](DATABASE_STANDARD.md)). Supertest puede usarse para tests de integración; si se agregan, van en `test/integration/` contra una BD descartable.

### Aislamiento entre clínicas

`npm run test:isolation` (`test/isolation/`, configuración aparte: `npm test` no la corre) arma una BD descartable cuyo nombre debe contener `isolation`, crea dos clínicas por la API de la plataforma y comprueba que un usuario de una no lee ni escribe nada de la otra: detalle por id (404), cada escritura con ids ajenos (404 y la fila intacta), listados y selectores, referencias cruzadas, idempotencia, `cliId` en el cuerpo ignorado, el área `platform` y la suspensión. Corre en el CI, en el trabajo de la base de datos ([ADR-0015](../adr/0015-multiClinic.md), decisión 3). Un módulo nuevo del área `clinical`, `admin` o `security` suma sus casos a esta suite.

## Cliente

Vitest + Testing Library con jsdom ([DEC-041](../decisiones/DEC-041-biblioteca-componentes.md)). `cd client && npm test` (`npm run test:watch` mientras se trabaja). Corre en el CI.

1. **Carpeta espejo:** `client/test/` replica `client/src/`. El test de `src/ui-component/forms/MoneyField.jsx` es `test/ui-component/forms/MoneyField.test.jsx`.
2. **Con los proveedores de la app:** `renderWithProviders` (tema con variables CSS y fechas en español) y, para campos, `renderInForm` (dentro de un formulario de react-hook-form, con `form.values()` y `form.submit()`), de `test/helpers/render.jsx`.
3. **Se prueba lo que ve y hace el usuario:** buscar por rol o etiqueta (`getByLabelText('Valor')`, `getByRole('button', { name: 'Guardar' })`), escribir con `userEvent`, y comprobar el valor que recibiría el servidor (`form.values()`), no el estado interno.
4. **Mínimo por componente compartido:** el caso normal, el valor que guarda en el formulario, el mensaje de error de su regla y el caso borde propio (decimales de más, opción sin tildes, rango invertido).
5. **Utilidades** (formatos, conversiones): tests puros, con los casos de redondeo y de entrada inválida.
6. Lo que jsdom no dibuja (gráficos, calendario en mes) se prueba en su estado vacío o en la vista de agenda, y se revisa a ojo en la página de muestra `/dev/components`.
