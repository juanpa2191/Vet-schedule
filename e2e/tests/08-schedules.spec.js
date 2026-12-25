// Horario de atención de la clínica A (ADR-0019): la administradora revisa y guarda el horario (el aviso
// del horario por defecto desaparece), ve los festivos de Colombia, programa un cierre el día del control
// que agendó la veterinaria y ve esa cita en "Por revisar". La agenda rechaza una cita en el cierre,
// sugiere las horas libres de otro día y deja agendar una urgencia el domingo marcada "Fuera de horario".
import { expect, test } from '@playwright/test';
import {
  bogotaDate,
  bogotaLabel,
  businessDayOffset,
  dialog,
  expectToast,
  field,
  login,
  nextWeekdayOffset,
  openPage,
  pickOption,
  readState,
  row,
  rowAction,
  shot,
  typeDate
} from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

// El control de la consulta quedó agendado el tercer día hábil a las 9:00 (03-clinic-a-vet.spec.js).
const CONTROL_DAY = businessDayOffset(3);
const FREE_DAY = businessDayOffset(4);
const SUNDAY = nextWeekdayOffset(0);

let page;
let state;

test.beforeAll(async ({ browser }) => {
  state = readState();
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

test('la agenda avisa que el horario es el de por defecto y la pantalla de horarios lo guarda', async () => {
  await openPage(page, '/clinical/appointments', 'Agenda');
  await expect(page.getByText(/La agenda usa el horario que el sistema puso por defecto/)).toBeVisible();
  await page.getByRole('link', { name: 'Revisar' }).click();
  await expect(page.getByRole('heading', { name: 'Horarios', exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Este es el horario que el sistema puso por defecto/)).toBeVisible();
  await expect(page.getByLabel('Lunes, tramo 1, abre')).toHaveValue('08:00');
  await expect(page.getByLabel('Sábado, tramo 1, cierra')).toHaveValue('12:00');
  await shot(page, '60-a-admin-horario-por-defecto');

  // El sábado se atiende también de 14:00 a 17:00.
  await page.getByRole('button', { name: 'Agregar tramo el sábado' }).click();
  await page.getByLabel('Sábado, tramo 2, abre').fill('14:00');
  await page.getByLabel('Sábado, tramo 2, cierra').fill('17:00');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expectToast(page, 'Horario de la clínica guardado.');
  await expect(page.getByText(/Este es el horario que el sistema puso por defecto/)).toBeHidden();
  await expect(page.getByLabel('Sábado, tramo 2, cierra')).toHaveValue('17:00');
  await shot(page, '61-a-admin-horario-guardado');
});

test('festivos de Colombia del año', async () => {
  await page.getByRole('tab', { name: 'Festivos' }).click();
  const year = new Date().getFullYear();
  const list = page.getByRole('list', { name: `Festivos de ${year}` });
  await expect(list.getByText('Navidad')).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(18);
  await shot(page, '62-a-admin-festivos');
});

test('un cierre el día del control deja esa cita en "Por revisar"', async () => {
  await page.getByRole('tab', { name: 'Clínica' }).click();
  await page.getByRole('button', { name: 'Agregar cierre' }).click();
  const form = dialog(page, 'Agregar cierre');
  await typeDate(page, form, 'Fecha', bogotaDate(CONTROL_DAY));
  await field(form, 'Motivo').fill('Capacitación del equipo');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expectToast(page, 'Cierre registrado.');
  await expect(form).toBeHidden();
  await expect(page.getByText(`${bogotaLabel(CONTROL_DAY)} · Todo el día`)).toBeVisible();

  await page.getByRole('tab', { name: 'Por revisar' }).click();
  const pending = page.getByRole('listitem').filter({ hasText: state.petA.name });
  await expect(pending.first()).toBeVisible();
  await expect(pending.first()).toContainText('Capacitación del equipo');
  await shot(page, '63-a-admin-citas-por-revisar');
});

test('la agenda rechaza el día del cierre, sugiere horas libres y agenda una urgencia el domingo', async () => {
  await openPage(page, '/clinical/appointments', 'Agenda');
  await expect(page.getByText(/La agenda usa el horario que el sistema puso por defecto/)).toBeHidden();
  await page.getByRole('button', { name: 'Agendar cita' }).click();
  const form = dialog(page, 'Agendar cita');
  await pickOption(page, form, 'Mascota', state.petA.name);
  await pickOption(page, form, 'Veterinario', state.vetA.lastname);
  await typeDate(page, form, 'Inicio', `${bogotaDate(CONTROL_DAY)} 10:00`);
  await field(form, 'Motivo').fill('Revisión de herida');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expectToast(page, 'Capacitación del equipo');
  await expect(form).toBeVisible();

  // Otro día hábil: el diálogo ofrece las horas libres del veterinario y una se elige con un clic.
  await typeDate(page, form, 'Inicio', `${bogotaDate(FREE_DAY)} 10:00`);
  const slots = form.getByTestId('free-slots');
  await expect(slots.getByRole('button', { name: '08:00' })).toBeVisible();
  await shot(page, '64-a-admin-horas-libres');
  await slots.getByRole('button', { name: '08:30' }).click();
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  // El domingo la clínica no atiende: solo como urgencia, marcada.
  await page.getByRole('button', { name: 'Agendar cita' }).click();
  const urgent = dialog(page, 'Agendar cita');
  await pickOption(page, urgent, 'Mascota', state.petA.name);
  await pickOption(page, urgent, 'Veterinario', state.vetA.lastname);
  await typeDate(page, urgent, 'Inicio', `${bogotaDate(SUNDAY)} 10:00`);
  await field(urgent, 'Motivo').fill('Urgencia: vómito persistente');
  await urgent.getByRole('button', { name: 'Guardar' }).click();
  await expectToast(page, 'no atiende');
  await urgent.getByLabel('Fuera de horario (urgencia)').check();
  await urgent.getByRole('button', { name: 'Guardar' }).click();
  await expect(urgent).toBeHidden();

  // En la ficha de la mascota, la cita del domingo aparece en las próximas y su detalle lleva la marca.
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const detail = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await detail.getByRole('button').filter({ hasText: `${bogotaLabel(SUNDAY)} 10:00 · Consulta` }).click();
  const apt = dialog(page, `Consulta · ${bogotaLabel(SUNDAY)} 10:00`);
  await expect(apt.getByText('Fuera de horario (urgencia)').first()).toBeVisible();
  await shot(page, '65-a-admin-urgencia-fuera-de-horario');
});
