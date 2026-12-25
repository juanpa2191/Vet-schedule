# Propuesta de cambio: carnet de vacunas y desparasitación en PDF

> Fase 12, bloque B ([`docs/plan-v1.md`](../../../../docs/plan-v1.md)). Estado: **Aceptada** por Juan el 2026-12-25 ("Aprobar así"); **implementada** el 2026-12-25 ([reporte](01-implementacion.md)). Sale de la decisión 6 de [ADR-0011](../../0011-vaccinations.md) ("El carnet en PDF queda para después de la fórmula (mismo mecanismo)").

| | |
| --- | --- |
| **Problema** | El propietario pide el carnet para viajar, para la guardería o la peluquería, o para llevarlo a otra clínica; hoy la clínica solo puede mostrarlo en pantalla |
| **Comportamiento actual** | La ficha de la mascota lista sus vacunas cerradas con la próxima dosis (`get_pet_vaccinations`); no hay PDF |
| **Comportamiento deseado** | Un botón "Carnet en PDF" en la ficha descarga un carnet con los datos de la clínica, la mascota y el propietario, las vacunas y las desparasitaciones cerradas, y la próxima fecha de cada una |
| **Clasificación** | Cambio en un módulo existente (`clinical/vaccinations`), sin BD salvo el permiso |
| **Módulos afectados** | `clinical/vaccinations`, `clinical/dewormings` ([ADR-0021](../../0021-dewormings.md)), `common/services/pdf.service.js` |
| **Archivos afectados** | `renderVaccinationCardPdf` en `pdf.service.js`; una función de lectura y un endpoint en `vaccinations`; el botón en la ficha de la mascota; una migración del permiso |

## Preguntas al pedido

- **¿Es real?** Sí: es el papel que más se le pide a una clínica después de la fórmula, y en Colombia se exige para viajar con la mascota y en muchos conjuntos y guarderías.
- **¿Ya existe algo?** `pdfkit` y `pdf.service.js` ya hacen la fórmula, el recibo y el cierre de caja con el encabezado de la clínica; el carnet reutiliza esas funciones.
- **¿Más simple?** Imprimir la pantalla de la ficha: sale con el menú y sin formato, y no sirve como documento.
- **¿Choca con una regla?** No. No agrega dependencias.

## Decisión propuesta

1. **Endpoint** `GET /api/clinical/vaccinations/get_vaccination_card_pdf?petId=…`, que responde el PDF para descargar (`attachment`, nombre `carnet-<historia>-<mascota>.pdf`). Mismo mecanismo que la fórmula (`get_prescription_pdf`).
2. **Contenido**, en tamaño carta como la fórmula:
   - Encabezado de la clínica (nombre, NIT, dirección, ciudad, teléfono), como la fórmula.
   - Mascota: nombre, número de historia, especie, raza, sexo, color, fecha de nacimiento (o "aprox." si es estimada), microchip y **su foto** si tiene ([ADR-0020](../../0020-attachments.md)).
   - Propietario: nombre y teléfono. **Sin** documento de identidad ni dirección.
   - **Vacunas cerradas**, de la más reciente a la más antigua: fecha, vacuna, laboratorio, lote, próxima dosis, veterinario y su tarjeta profesional.
   - **Desparasitaciones cerradas**: fecha, tipo (interna, externa, las dos), producto, dosis, próxima fecha y veterinario.
   - Un registro corregido lleva "corregida el …", como la fórmula. **Las anuladas no salen.** Los abiertos no salen (no están firmados).
   - Pie: "Generado el … por …", con la fecha en la zona de la clínica, y el número de página.
3. **Sin firma escaneada:** cada fila nombra a su veterinario con la tarjeta profesional, porque un carnet reúne varias atenciones de varios veterinarios.
4. **Sin guardar el PDF:** se genera cada vez, con los datos del momento.
5. **Permiso nuevo** `clinical.vaccinations.printCard` (245), para los **tres perfiles** (el Auxiliar imprime, como la fórmula).
6. **Mascota fallecida:** el carnet se puede generar; lleva "Fallecida el …" bajo el nombre.
7. **Alcance de clínica:** la mascota y sus registros con el alcance central de Prisma; otra clínica recibe 404. La suite de aislamiento lo cubre.

## Impacto

| Área | Impacto |
| --- | --- |
| BD | Solo el permiso 245 en los perfiles de cada clínica |
| API | Un endpoint `GET` |
| Backend | `renderVaccinationCardPdf`, lectura de vacunas y desparasitaciones cerradas |
| Frontend | Botón "Carnet en PDF" en la ficha de la mascota |
| Seguridad | Sin documento ni dirección del propietario en el PDF |
| Auditoría | No aplica: solo lectura, como el PDF de la fórmula |
| Transacciones, idempotencia | No aplica (solo lectura) |

## Alternativas

- **Tamaño carnet de bolsillo (media carta):** se ve más como el carnet de papel, pero no cabe la tabla con lote y tarjeta profesional; con carta se imprime en cualquier impresora y se dobla.
- **Enviarlo al propietario por correo o WhatsApp:** espera el canal real de los recordatorios (preguntas A, B y C de [ADR-0018](../../0018-reminders.md)).

## Implementación recomendada

Fichas 12.9 a 12.12 del plan.

## Riesgos

- Un carnet muy largo (mascota de muchos años) pasa a varias páginas: la tabla repite su encabezado en cada página.

## Tests necesarios

`renderVaccinationCardPdf` con vacunas, desparasitaciones, una corregida y sin registros; el service excluye anuladas y abiertas; 404 con una mascota de otra clínica; permiso; prueba e2e que descarga el carnet.

## Documentación a actualizar

ADR-0011 (decisión 6 y "Cambios"), [`REUSE_CATALOG`](../../../REUSE_CATALOG.md) si alguna función del PDF pasa a ser compartida, `PROJECT_STATE`.

## Desglose en tareas

Se escribe en esta carpeta (`desglose.md`) cuando Juan apruebe la fase.

## Requiere aprobación explícita

Sí: cambia la semilla de permisos.
