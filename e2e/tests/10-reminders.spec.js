// Recordatorios al propietario en la clínica A (ADR-0018), con el envío simulado: la administradora
// enciende WhatsApp, prueba el envío al teléfono de la clínica y activa los recordatorios; agenda una
// cita urgente en unas horas para la mascota cuyo propietario autorizó WhatsApp y pide "Revisar ahora":
// el aviso de la cita aparece en Recordatorios (enviado por WhatsApp, o pendiente si la hora de la
// clínica está fuera de la ventana de envío) y en la ficha de la mascota.
import { expect, test } from '@playwright/test';
import { dialog, expectToast, field, login, openPage, pickOption, readState, row, rowAction, shot, typeDate } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let page;
let state;

/** "dd/mm/aaaa HH:mm" en Bogotá dentro de `hours` horas, redondeado a los 5 minutos siguientes. */
const bogotaIn = (hours) => {
  const date = new Date(Date.now() + hours * 3_600_000);
  date.setUTCMinutes(Math.ceil(date.getUTCMinutes() / 5) * 5, 0, 0);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(date)
    .reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
};

test.beforeAll(async ({ browser }) => {
  state = readState();
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

test('configura WhatsApp, prueba el envío y activa los recordatorios', async () => {
  await openPage(page, '/admin/clinicSettings', 'Datos de la clínica');
  await expect(page.getByText('Recordatorios a los propietarios')).toBeVisible();
  await page.getByLabel('WhatsApp', { exact: true }).check();
  await field(page, 'Enviar desde').fill('06:00');
  await field(page, 'Enviar hasta').fill('22:00');
  await page.getByRole('button', { name: 'Guardar recordatorios' }).click();
  await expectToast(page, 'Configuración de recordatorios guardada.');

  await page.getByRole('button', { name: /^Probar WhatsApp/ }).click();
  await expectToast(page, 'Ya puedes activar los recordatorios.');
  await expect(page.getByText(/Última prueba exitosa/)).toBeVisible();
  await page.getByLabel('Recordatorios activos', { exact: true }).check();
  await page.getByRole('button', { name: 'Guardar recordatorios' }).click();
  await expectToast(page, 'Configuración de recordatorios guardada.');
  await shot(page, '99a-a-admin-recordatorios-activos');
});

test('una cita en unas horas genera su aviso al revisar, visible en Recordatorios y en la ficha', async () => {
  await openPage(page, '/clinical/appointments', 'Agenda');
  await page.getByRole('button', { name: 'Agendar cita' }).click();
  const form = dialog(page, 'Agendar cita');
  await pickOption(page, form, 'Mascota', state.petA.name);
  await pickOption(page, form, 'Veterinario', state.vetA.lastname);
  await typeDate(page, form, 'Inicio', bogotaIn(5));
  await field(form, 'Motivo').fill('Control de herida (recordatorio)');
  // Puede caer fuera del horario de atención: se agenda como urgencia.
  await form.getByLabel('Fuera de horario (urgencia)').check();
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  await openPage(page, '/clinical/reminders', 'Recordatorios');
  await expect(page.getByText(/envío simulado/)).toBeVisible();
  await page.getByRole('button', { name: 'Revisar ahora' }).click();
  await expectToast(page, 'Revisión hecha:');
  const reminder = row(page, state.petA.name).filter({ hasText: 'Cita' }).first();
  await expect(reminder).toBeVisible();
  await expect(reminder.getByText(/^(Enviado|Pendiente)$/)).toBeVisible();
  if (await reminder.getByText('Enviado').count()) {
    await expect(reminder).toContainText('WhatsApp');
    await rowAction(page, reminder, 'Ver mensaje');
    const message = dialog(page, 'Mensaje del recordatorio');
    await expect(message.getByText(/te recuerda la cita de consulta de/)).toBeVisible();
    await expect(message.getByText(/Si no quieres recibir estos mensajes, avísale a la clínica\./)).toBeVisible();
    await shot(page, '99b-a-admin-mensaje-del-recordatorio');
    await message.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  }
  await shot(page, '99c-a-admin-recordatorios');

  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const detail = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await expect(detail.getByText('Recordatorios recientes')).toBeVisible();
  await expect(detail.getByTestId('reminder-status').getByText(/^Recordatorio de la cita: /).first()).toBeVisible();
});
