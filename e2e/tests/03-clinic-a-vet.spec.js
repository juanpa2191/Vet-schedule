// La veterinaria de la clínica A atiende: consulta (crear, cerrar y firmar, corregir), consulta con
// próximo control que agenda la cita al cerrarse, vacunación, fórmula médica con su PDF y la agenda
// (agendar, confirmar, reprogramar, cancelar y atender).
import { expect, test } from '@playwright/test';
import { bogotaDate, bogotaLabel, businessDayOffset, confirm, dialog, field, login, openPage, pickOption, readState, row, rowAction, shot, typeDate } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

// La agenda solo acepta citas en el horario de atención (ADR-0019): días hábiles, sin festivos.
const DETAIL_DAY = businessDayOffset(1);
const CALENDAR_DAY = businessDayOffset(2);
const CONTROL_DAY = businessDayOffset(3);

let page;
let state;
let petTitle;

test.beforeAll(async ({ browser }) => {
  state = readState();
  petTitle = new RegExp(`^${state.petA.name} · historia \\d+$`);
  page = await browser.newPage();
  await login(page, { email: state.vetA.email, password: state.vetA.password });
});

test.afterAll(async () => {
  await page?.close();
});

/** Abre la ficha de la mascota de la clínica A desde el listado. */
const openPetDetail = async () => {
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const detail = dialog(page, petTitle);
  await expect(detail).toBeVisible();
  await expect(detail.getByText('Historia clínica')).toBeVisible();
  return detail;
};

/** Registro de la historia clínica (botón de la línea de tiempo) por tipo y estado. */
const historyItem = (detail, type, stateLabel) =>
  detail.getByRole('button').filter({ hasText: type }).filter({ hasText: stateLabel }).first();

let detail;

test('la veterinaria abre la ficha de la mascota', async () => {
  detail = await openPetDetail();
  await expect(detail.getByRole('button', { name: 'Nueva consulta' })).toBeVisible();
  await shot(page, '21-a-vet-ficha-de-la-mascota');
});

test('consulta: crear', async () => {
  await detail.getByRole('button', { name: 'Nueva consulta' }).click();
  const form = dialog(page, 'Nueva consulta');
  await expect(form).toBeVisible();
  await field(form, 'Motivo de consulta').fill('Vómito desde ayer');
  await field(form, 'Anamnesis').fill('Comió algo en la calle. Sin fiebre referida.');
  await field(form, 'Peso').fill('12,5');
  await field(form, 'Temperatura').fill('38,6');
  await field(form, 'Diagnóstico presuntivo').fill('Gastritis aguda');
  await shot(page, '22-a-vet-nueva-consulta');
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(historyItem(detail, 'Consulta', 'En elaboración')).toBeVisible();
  await shot(page, '23-a-vet-consulta-en-elaboracion');
});

test('consulta: cerrar y firmar', async () => {
  await historyItem(detail, 'Consulta', 'En elaboración').click();
  const record = dialog(page, /^Consulta · /);
  await expect(record.getByText('Vómito desde ayer', { exact: true })).toBeVisible();
  await record.getByRole('button', { name: 'Cerrar y firmar' }).click();
  await confirm(page, 'Cerrar y firmar');
  await expect(record.getByText(/^Firmado por /)).toBeVisible();
  await shot(page, '24-a-vet-consulta-cerrada');
});

test('consulta: corregir con motivo', async () => {
  const record = dialog(page, /^Consulta · /);
  await record.getByRole('button', { name: 'Corregir' }).click();
  const form = dialog(page, 'Corregir consulta');
  await field(form, 'Motivo de la corrección').fill('Faltaba el diagnóstico final confirmado.');
  await field(form, 'Diagnóstico final').fill('Gastritis aguda por ingesta');
  await shot(page, '25-a-vet-corregir-consulta');
  await form.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(form).toBeHidden();
  await expect(record.getByText(/^Corregido · /)).toBeVisible();
  await expect(record.getByText('Motivo: Faltaba el diagnóstico final confirmado.')).toBeVisible();
  // Historial legible (fase 11): la mascota y el veterinario por su nombre, sin ids técnicos.
  await expect(record.getByText(new RegExp(`^Mascota: — → ${state.petA.name} \\(HC \\d+\\)$`))).toBeVisible();
  await expect(record.getByText(/^Veterinario responsable: — → /)).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  await expect(record.getByText(/^Fecha de atención: — → /)).not.toContainText(/T\d{2}:\d{2}:\d{2}/);
  await shot(page, '26-a-vet-consulta-corregida');
  await record.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(record).toBeHidden();
  await expect(historyItem(detail, 'Consulta', 'Cerrado')).toBeVisible();
});

test('consulta con próximo control: al cerrarla se agenda la cita del control', async () => {
  await detail.getByRole('button', { name: 'Nueva consulta' }).click();
  const form = dialog(page, 'Nueva consulta');
  await field(form, 'Motivo de consulta').fill('Revisión general');
  await field(form, 'Peso').fill('12,8');
  // Sin diagnóstico la consulta no se puede cerrar (el servidor lo exige).
  await field(form, 'Diagnóstico presuntivo').fill('Paciente sano');
  await typeDate(page, form, 'Próximo control', bogotaDate(CONTROL_DAY));
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();

  await historyItem(detail, 'Consulta', 'En elaboración').click();
  const record = dialog(page, /^Consulta · /);
  await record.getByRole('button', { name: 'Cerrar y firmar' }).click();
  await expect(record.getByText('Cerrar y agendar el control')).toBeVisible();
  // El veterinario responsable viene elegido y la hora propuesta es las 9:00 del día del control.
  await expect(record.getByRole('combobox', { name: 'Veterinario' })).toHaveValue(new RegExp(state.vetA.lastname));
  await shot(page, '27-a-vet-cerrar-y-agendar-control');
  await record.getByRole('button', { name: 'Cerrar y agendar' }).click();
  await expect(record.getByText(/^Firmado por /)).toBeVisible();
  await record.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(record).toBeHidden();

  const upcoming = detail.getByRole('button').filter({ hasText: `${bogotaLabel(CONTROL_DAY)} 09:00 · Control` });
  await expect(upcoming).toBeVisible();
  await shot(page, '28-a-vet-control-en-proximas-citas');
});

test('vacunación: registrar y cerrar', async () => {
  await detail.getByRole('button', { name: 'Registrar vacuna' }).click();
  const form = dialog(page, 'Registrar vacuna');
  await expect(form.getByRole('combobox', { name: 'Veterinario responsable' })).toHaveValue(new RegExp(state.vetA.lastname));
  await pickOption(page, form, 'Vacuna del catálogo', 'Rabia');
  await expect(form.getByText(/^Sugerida: /)).toBeVisible();
  await field(form, 'Laboratorio').fill('Zoetis');
  await field(form, 'Lote').fill('L-2026-01');
  await shot(page, '29-a-vet-registrar-vacuna');
  await form.getByRole('button', { name: 'Guardar y cerrar' }).click();
  await expect(form).toBeHidden();
  await expect(historyItem(detail, 'Vacunación', 'Cerrado')).toBeVisible();
  await expect(detail.getByText('Rabia').first()).toBeVisible();
  await shot(page, '30-a-vet-vacuna-y-carnet');
});

test('fórmula médica: crear, cerrar y descargar el PDF', async () => {
  await detail.getByRole('button', { name: 'Nueva fórmula' }).click();
  const form = dialog(page, 'Nueva fórmula');
  await field(form, 'Diagnóstico').fill('Gastritis aguda por ingesta');
  const item = form.getByRole('group', { name: 'Medicamento 1' });
  await field(item, 'Medicamento').fill('Omeprazol 20 mg');
  await field(item, 'Dosis').fill('1 tableta');
  await field(item, 'Frecuencia').fill('Cada 24 horas');
  await field(item, 'Duración').fill('7 días');
  await shot(page, '31-a-vet-nueva-formula');
  await form.getByRole('button', { name: 'Guardar y cerrar' }).click();
  await expect(form).toBeHidden();

  await historyItem(detail, 'Fórmula médica', 'Cerrado').click();
  const record = dialog(page, /^Fórmula médica · /);
  await expect(record.getByRole('listitem').filter({ hasText: /^1\. Omeprazol 20 mg/ })).toBeVisible();
  await shot(page, '32-a-vet-formula-cerrada');

  const pdfResponse = page.waitForResponse((response) => response.url().includes('/get_prescription_pdf'));
  const download = page.waitForEvent('download');
  await record.getByRole('button', { name: 'Imprimir PDF' }).click();
  const response = await pdfResponse;
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^formula-\d+\.pdf$/);
  await record.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(record).toBeHidden();
});

test('agenda: agendar, confirmar, reprogramar y cancelar una cita desde la ficha', async () => {
  const day = bogotaDate(DETAIL_DAY);
  const label = bogotaLabel(DETAIL_DAY);
  await detail.getByRole('button', { name: 'Agendar cita' }).click();
  const form = dialog(page, 'Agendar cita');
  await expect(form.getByRole('combobox', { name: 'Veterinario' })).toHaveValue(new RegExp(state.vetA.lastname));
  await typeDate(page, form, 'Inicio', `${day} 10:00`);
  await field(form, 'Motivo').fill('Chequeo de piel');
  await shot(page, '33-a-vet-agendar-cita');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  await detail.getByRole('button').filter({ hasText: `${label} 10:00 · Consulta` }).click();
  const apt = dialog(page, `Consulta · ${label} 10:00`);
  await expect(apt.getByText('Agendada', { exact: true })).toBeVisible();
  await apt.getByRole('button', { name: 'Confirmar' }).click();
  await expect(apt.getByText('Confirmada', { exact: true }).first()).toBeVisible();

  // Cambiar la hora de una cita confirmada la reprograma: vuelve a agendada.
  await apt.getByRole('button', { name: 'Editar' }).click();
  const edit = dialog(page, 'Editar cita');
  await typeDate(page, edit, 'Inicio', `${day} 11:00`);
  await edit.getByRole('button', { name: 'Guardar' }).click();
  await expect(edit).toBeHidden();
  const moved = dialog(page, `Consulta · ${label} 11:00`);
  await expect(moved.getByText(/^Reprogramada · /)).toBeVisible();
  await shot(page, '34-a-vet-cita-reprogramada');

  await moved.getByRole('button', { name: 'Cancelar cita' }).click();
  await field(moved, 'Motivo de la cancelación').fill('El propietario no puede asistir.');
  await moved.getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(moved.getByText('Cancelada', { exact: true }).first()).toBeVisible();
  await shot(page, '35-a-vet-cita-cancelada');
  await moved.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(moved).toBeHidden();
  await detail.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(detail).toBeHidden();
});

test('agenda: agendar desde el calendario y atender la cita (abre la consulta)', async () => {
  const day = bogotaDate(CALENDAR_DAY);
  const label = bogotaLabel(CALENDAR_DAY);
  await openPage(page, '/clinical/appointments', 'Agenda');
  await page.getByRole('button', { name: 'Agendar cita' }).click();
  const form = dialog(page, 'Agendar cita');
  await pickOption(page, form, 'Mascota', state.petA.name);
  await expect(form.getByRole('combobox', { name: 'Veterinario' })).toHaveValue(new RegExp(state.vetA.lastname));
  await typeDate(page, form, 'Inicio', `${day} 15:00`);
  await field(form, 'Motivo').fill('Seguimiento');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  // La lista (Agenda) muestra las citas de los próximos días.
  await page.locator('.rbc-toolbar').getByRole('button', { name: 'Agenda', exact: true }).click();
  const event = page.getByText(new RegExp(`${state.petA.name} · Consulta`)).first();
  await expect(event).toBeVisible();
  await shot(page, '36-a-vet-calendario');
  await event.click();
  const apt = dialog(page, `Consulta · ${label} 15:00`);
  await apt.getByRole('button', { name: 'Atender: consulta' }).click();
  await confirm(page, 'Atender');
  const record = dialog(page, /^Consulta · /).filter({ hasText: 'Veterinario responsable' });
  await expect(record.getByText('En elaboración', { exact: true })).toBeVisible();
  await shot(page, '37-a-vet-cita-atendida-consulta-abierta');
  await record.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(apt.getByText('Atendida', { exact: true }).first()).toBeVisible();
  await expect(apt.getByRole('button', { name: 'Ver el registro de la atención' })).toBeVisible();
  await shot(page, '38-a-vet-cita-atendida');
});
