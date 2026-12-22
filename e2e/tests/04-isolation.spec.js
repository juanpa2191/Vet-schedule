// Aislamiento entre clínicas en la pantalla (ADR-0015): el administrador de la clínica B no ve los
// propietarios, mascotas, citas ni usuarios de la clínica A, y la clínica A no ve lo que crea B.
import { expect, test } from '@playwright/test';
import { dialog, field, login, logout, NEW_PASSWORD, openPage, readState, row, shot, writeState } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let state;
let page;

// Una sola ventana para los dos usuarios: se cierra sesión y se entra con el otro, sin recargar la app.
test.beforeAll(async ({ browser }) => {
  state = readState();
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page?.close();
});

test('la clínica B no ve los datos de la clínica A', async () => {
  const { admin } = state.clinics.b;
  await login(page, { email: admin.email, password: state.tempPasswordB });
  const forced = dialog(page, 'Cambia tu contraseña');
  await field(forced, 'Contraseña temporal').fill(state.tempPasswordB);
  await field(forced, 'Contraseña nueva').fill(NEW_PASSWORD);
  await field(forced, 'Repite la contraseña nueva').fill(NEW_PASSWORD);
  await forced.getByRole('button', { name: 'Cambiar y continuar' }).click();
  await expect(forced).toBeHidden();
  writeState({ passwordB: NEW_PASSWORD });

  await openPage(page, '/admin/clinicSettings', 'Datos de la clínica');
  await expect(field(page, 'Nombre de la clínica')).toHaveValue(state.clinics.b.name);

  await openPage(page, '/clinical/owners', 'Propietarios');
  await expect(page.getByText('Todavía no hay propietarios.')).toBeVisible();
  await expect(row(page, state.ownerA.name)).toHaveCount(0);
  await shot(page, '40-b-admin-propietarios-vacio');

  await openPage(page, '/clinical/pets', 'Mascotas');
  await expect(page.getByText('Todavía no hay mascotas.')).toBeVisible();
  await expect(row(page, state.petA.name)).toHaveCount(0);
  await shot(page, '41-b-admin-mascotas-vacio');

  await openPage(page, '/clinical/appointments', 'Agenda');
  await page.locator('.rbc-toolbar').getByRole('button', { name: 'Agenda', exact: true }).click();
  await expect(page.getByText(state.petA.name)).toHaveCount(0);
  await shot(page, '42-b-admin-agenda-sin-citas-de-a');

  await openPage(page, '/security/users', 'Usuarios');
  await expect(row(page, state.clinics.b.admin.email)).toBeVisible();
  await expect(row(page, state.vetA.email)).toHaveCount(0);
  await expect(row(page, state.clinics.a.admin.email)).toHaveCount(0);
  await shot(page, '43-b-admin-usuarios-solo-de-b');

  // Un propietario de B, para comprobar el otro sentido.
  const ownerB = { name: `Bernardo Propietario B ${state.run}`, document: `20${state.run}`, mobile: '3109876543' };
  await openPage(page, '/clinical/owners', 'Propietarios');
  await page.getByRole('button', { name: 'Nuevo propietario' }).first().click();
  const form = dialog(page, 'Nuevo propietario');
  await field(form, 'Número de documento').fill(ownerB.document);
  await field(form, 'Nombre o razón social').fill(ownerB.name);
  await field(form, 'Móvil').fill(ownerB.mobile);
  await form.getByRole('radio', { name: 'Formulario digital' }).check();
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, ownerB.name)).toBeVisible();
  await shot(page, '44-b-admin-propietario-de-b');
  writeState({ ownerB });
});

test('la clínica A no ve el propietario de la clínica B', async () => {
  const { ownerB } = readState();
  await logout(page);
  await login(page, { email: state.clinics.a.admin.email, password: NEW_PASSWORD });
  await openPage(page, '/clinical/owners', 'Propietarios');
  await expect(row(page, state.ownerA.name)).toBeVisible();
  await expect(row(page, ownerB.name)).toHaveCount(0);
  // Tampoco aparece al buscarlo por su documento.
  await page.getByRole('button', { name: 'Filtros' }).click();
  const filters = page.getByRole('dialog', { name: 'Filtros' });
  await field(filters, 'Documento, nombre o móvil').fill(ownerB.document);
  await filters.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByText('Ningún propietario coincide con los filtros.')).toBeVisible();
  await shot(page, '45-a-admin-no-ve-propietario-de-b');
});
