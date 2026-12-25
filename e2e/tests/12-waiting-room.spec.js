// Sala de espera de la clínica A (ADR-0022): la administradora agenda una cita para hoy (marcada fuera de
// horario, para no depender del día ni de la hora en que corre el CI), la marca "Llegó" en la sala, la ve
// en "En sala" con la hora de llegada y la deshace; registra una llegada sin cita urgente (no depende del
// horario), ve la tarjeta del inicio, la atiende desde la sala (abre la consulta) y la ve "En atención";
// por último la cita agendada llega y "se fue" (se cancela con el motivo prellenado).
import { expect, test } from '@playwright/test';
import { bogotaDate, confirm, dialog, expectToast, field, login, openPage, pickOption, readState, shot, typeDate } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

/** Hora de Bogotá dentro de 15 minutos, redondeada a 5: "HH:MM", y los minutos del día. */
const soonInBogota = () => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date())
    .reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  const minutes = Math.ceil((Number(parts.hour) * 60 + Number(parts.minute) + 15) / 5) * 5;
  const pad = (value) => String(value).padStart(2, '0');
  return { minutes, label: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}` };
};

const SOON = soonInBogota();
// Una cita de 30 minutos empieza y termina el mismo día de la clínica: cerca de la medianoche de Bogotá
// la cita de hoy no cabe y las pruebas que la usan se saltan (la llegada sin cita sí corre).
const LATE_NIGHT = SOON.minutes > 23 * 60 + 25;

let page;
let state;
let reasons;

test.beforeAll(async ({ browser }) => {
  state = readState();
  reasons = { scheduled: `Control en sala ${state.run}`, walkIn: `Llegó cojeando ${state.run}` };
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

const room = (name) => page.getByRole('region', { name, exact: true });
const card = (columnName, text) => room(columnName).getByRole('article').filter({ hasText: text });

test('una cita de hoy: Llegó la pasa a "En sala" con la hora de llegada y Deshacer la devuelve', async () => {
  test.skip(LATE_NIGHT, 'Cerca de la medianoche de Bogotá no cabe una cita de hoy.');
  await openPage(page, '/clinical/appointments', 'Agenda');
  await page.getByRole('button', { name: 'Agendar cita' }).click();
  const form = dialog(page, 'Agendar cita');
  await pickOption(page, form, 'Mascota', state.petA.name);
  await pickOption(page, form, 'Veterinario', state.vetA.lastname);
  await typeDate(page, form, 'Inicio', `${bogotaDate(0)} ${SOON.label}`);
  await field(form, 'Motivo').fill(reasons.scheduled);
  await form.getByLabel('Fuera de horario (urgencia)').check();
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  await openPage(page, '/clinical/waitingRoom', 'Sala de espera');
  const upcoming = card('Por llegar', reasons.scheduled);
  await expect(upcoming).toBeVisible();
  await expect(upcoming).toContainText(`Cita ${SOON.label}`);
  await shot(page, '120-a-admin-sala-por-llegar');
  await upcoming.getByRole('button', { name: 'Llegó', exact: true }).click();
  await expectToast(page, 'Llegada registrada.');
  const waiting = card('En sala', reasons.scheduled);
  await expect(waiting).toBeVisible();
  await expect(waiting).toContainText(/Llegó \d{2}:\d{2}/);
  await expect(upcoming).toHaveCount(0);
  await shot(page, '121-a-admin-sala-en-sala');

  await waiting.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await confirm(page, 'Deshacer');
  await expectToast(page, 'Llegada deshecha.');
  await expect(card('Por llegar', reasons.scheduled)).toBeVisible();
  await expect(card('En sala', reasons.scheduled)).toHaveCount(0);
});

test('llegó sin cita: entra urgente a la sala y el inicio muestra cuántos esperan', async () => {
  await openPage(page, '/clinical/waitingRoom', 'Sala de espera');
  await page.getByRole('button', { name: 'Llegó sin cita' }).click();
  const form = dialog(page, 'Llegó sin cita');
  await pickOption(page, form, 'Mascota', state.petA.name);
  await pickOption(page, form, 'Veterinario', state.vetA.lastname);
  await field(form, 'Motivo').fill(reasons.walkIn);
  await form.getByRole('checkbox', { name: /^Urgente/ }).check();
  await shot(page, '122-a-admin-llego-sin-cita');
  await form.getByRole('button', { name: 'Registrar llegada' }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Llegada sin cita registrada.');

  const waiting = card('En sala', reasons.walkIn);
  await expect(waiting).toBeVisible();
  await expect(waiting.getByText('Urgente', { exact: true })).toBeVisible();
  await expect(waiting.getByText('Sin cita', { exact: true })).toBeVisible();
  await expect(waiting).toContainText(/Recién llegó|Espera \d+ min/);
  // Una llegada sin cita no se deshace: se cancela.
  await expect(waiting.getByRole('button', { name: 'Deshacer', exact: true })).toHaveCount(0);
  await shot(page, '123-a-admin-sala-urgente-sin-cita');

  await page.goto('/dashboard');
  const summary = page.getByText(/en la sala de espera$/).first();
  await expect(summary).toBeVisible();
  await shot(page, '124-a-admin-inicio-sala-de-espera');
  await page.getByRole('link', { name: 'Ir a la sala' }).click();
  await expect(page.getByRole('heading', { name: 'Sala de espera', exact: true }).first()).toBeVisible();
});

test('atender desde la sala abre la consulta y la cita pasa a "En atención"', async () => {
  const waiting = card('En sala', reasons.walkIn);
  await expect(waiting).toBeVisible();
  await waiting.getByRole('button', { name: 'Atender', exact: true }).click();
  const apt = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Atender: consulta' }) });
  await expect(apt).toBeVisible();
  await expect(apt.getByText('En sala', { exact: true }).first()).toBeVisible();
  await apt.getByRole('button', { name: 'Atender: consulta' }).click();
  await confirm(page, 'Atender');
  const record = dialog(page, /^Consulta · /).filter({ hasText: 'Veterinario responsable' });
  await expect(record.getByText('En elaboración', { exact: true })).toBeVisible();
  await record.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(record).toBeHidden();
  const detail = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Ver el registro de la atención' }) });
  await expect(detail.getByText('Atendida', { exact: true }).first()).toBeVisible();
  await detail.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(detail).toBeHidden();

  const attending = card('En atención', reasons.walkIn);
  await expect(attending).toBeVisible();
  await expect(attending).toContainText(/En atención desde \d{2}:\d{2}/);
  await expect(card('En sala', reasons.walkIn)).toHaveCount(0);
  await shot(page, '125-a-admin-sala-en-atencion');
});

test('la cita de hoy llega y se va sin ser atendida: se cancela con el motivo prellenado', async () => {
  test.skip(LATE_NIGHT, 'Cerca de la medianoche de Bogotá no cabe una cita de hoy.');
  const upcoming = card('Por llegar', reasons.scheduled);
  await upcoming.getByRole('button', { name: 'Llegó', exact: true }).click();
  await expectToast(page, 'Llegada registrada.');
  const waiting = card('En sala', reasons.scheduled);
  await expect(waiting).toBeVisible();
  await waiting.getByRole('button', { name: 'Se fue', exact: true }).click();
  const form = dialog(page, 'Se fue sin ser atendido');
  await expect(field(form, 'Motivo')).toHaveValue('Se fue sin ser atendido');
  await form.getByRole('button', { name: 'Registrar salida' }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Cita cancelada.');
  await expect(card('En sala', reasons.scheduled)).toHaveCount(0);
  await expect(card('Por llegar', reasons.scheduled)).toHaveCount(0);
  await shot(page, '126-a-admin-sala-se-fue');
});
