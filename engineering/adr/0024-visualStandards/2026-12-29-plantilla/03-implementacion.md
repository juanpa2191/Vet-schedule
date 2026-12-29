Ficha                 03 — Poner al día los listados

Estado                COMPLETADA

Archivos              En `client/src/views/`:

- Listados (columna de filtros, papel de cada columna, semáforo, filtros en la tabla): `clinical/owners/OwnersPage`, `clinical/pets/PetsPage`, `clinical/reminders/RemindersPage`, `inventory/{products/ProductsPage,entries/EntriesPage,movements/MovementsPage}`, `billing/{sales/SalesPage,cashSessions/CashSessionsPage}`, `platform/clinics/ClinicPage`, `admin/{services/ServicesPage,vaccines/VaccinesPage,breeds/BreedsPage,municipalities/MunicipalitiesPage,species/SpeciesPage}`
- Copiados de PLANTILLA (antes iguales a `82ad618~1`, comprobado): `security/profiles/ProfilePage.jsx`, `security/users/UserPage.jsx`
- Solo `hideTitleOnMobile`: `clinical/appointments/{AppointmentsPage,WaitingRoomPage}`, `clinical/conversations/ConversationsPage`, `clinical/schedules/SchedulesPage`, `admin/clinicSettings/ClinicSettingsPage`, `billing/billingSettings/BillingSettingsPage`, `dashboard/DashboardPage`
- `e2e/tests/04-isolation.spec.js` (filtro en el encabezado); `client/test/views/listCards.test.jsx` (nuevo)

Tests unitarios       `listCards.test.jsx`, a 390 px: ventas (comprador, total y número a la vista; abierta solo como etiqueta amarilla), productos (vencido con texto para el lector de pantalla), entradas (filtrar por fechas llama a la API con `from` y `to`). Ningún test actual necesitó ajuste.

Verificación

- `cd client && npm run lint`: sin errores.
- `cd client && npm test`: 68 archivos, 242 tests en verde.
- `cd client && npm run build`: correcto.
- `node --check e2e/tests/04-isolation.spec.js`: correcto. Los e2e no se corrieron (encargo).
- `cd server && npm run lint`: 0 errores, 5 avisos.
- `cd server && npm test`: 605 de 606. Falla `reuseCatalog` ("toda fila del catálogo nombra algo que existe"), esperado hasta la Tarea 4. En una primera corrida falló además `appointments.waitingRoom.test.js:79` ("acciones permitidas: llegó solo hoy…"), que en la segunda pasó: parece depender de la hora. Esta ficha no toca `server/`.

Desvíos               Ninguno. No se pasó Prettier: el repositorio ya no lo cumple en estos archivos y habría reformateado código ajeno a la ficha.

Componentes           Reutilizados: `MasterPage`, `DataTable`, `FilterButton`, `MainCard`, `utils/signal.js`. Ninguno nuevo.

Diseño                Lista de `DESIGN_SYSTEM.md`:

- Colores por clave de paleta, sin hex: ✅. Claro y oscuro: no revisado (sin navegador).
- Importes: ✅ sin cambios.
- Cuatro estados: ✅ sin cambios.
- Solo ícono con `aria-label`; estados con texto (semáforo con etiqueta): ✅.
- 360 y 390 px, 768 y 1440 px: no revisado en navegador; a 390 px solo en jsdom (ventas, productos, entradas).
- Textos en español y género: ✅.
- Avisos y confirmaciones: ✅ sin cambios.
- Secciones de formulario: no aplica.

Para revisar en navegador: en la tabla, el campo de texto de propietarios, mascotas, ventas y productos tiene una etiqueta larga que en el encabezado puede verse cortada (`short` la acortaría; la ficha no lo pide). La tarjeta del inicio omite también el saludo "Hola, …" en el teléfono.
