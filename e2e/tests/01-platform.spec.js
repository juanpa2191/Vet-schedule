// Plataforma (ADR-0015, decisión 4): el administrador de la plataforma da de alta dos clínicas con su
// primer administrador, lee la contraseña temporal, edita una clínica y suspende y reactiva otra.
import { expect, test } from '@playwright/test';
import { dialog, field, login, nit, openPage, platformUser, readState, resetState, row, rowAction, confirm, shot, writeState } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

// Un sufijo por corrida: el recorrido se puede repetir contra la misma base.
const RUN = Date.now().toString().slice(-7);
const CLINICS = {
  a: {
    name: `Clínica A e2e ${RUN}`,
    taxId: nit(`90${RUN}1`),
    phone: '6045551000',
    address: 'Calle 10 # 40-20',
    city: 'Medellín',
    admin: { name: 'Ana', lastname: 'Administradora', email: `admin.a.${RUN}@e2e.local` }
  },
  b: {
    name: `Clínica B e2e ${RUN}`,
    taxId: nit(`80${RUN}2`),
    phone: '6045552000',
    address: 'Carrera 43A # 1-50',
    city: 'Bogotá',
    admin: { name: 'Bruno', lastname: 'Administrador', email: `admin.b.${RUN}@e2e.local` }
  }
};

let page;

test.beforeAll(async ({ browser }) => {
  resetState({ run: RUN, clinics: CLINICS });
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page?.close();
});

const createClinic = async (key, shotName) => {
  const clinic = CLINICS[key];
  await page.getByRole('button', { name: 'Nueva clínica' }).first().click();
  const form = dialog(page, 'Nueva clínica');
  await expect(form).toBeVisible();
  await field(form, 'Nombre de la clínica').fill(clinic.name);
  await field(form, 'NIT').fill(clinic.taxId);
  await field(form, 'Teléfono').fill(clinic.phone);
  await field(form, 'Dirección').fill(clinic.address);
  await field(form, 'Ciudad').fill(clinic.city);
  await field(form, 'Nombre').fill(clinic.admin.name);
  await field(form, 'Apellido').fill(clinic.admin.lastname);
  await field(form, 'Correo').fill(clinic.admin.email);
  await shot(page, `${shotName}-formulario`);
  await form.getByRole('button', { name: 'Guardar' }).click();

  // La contraseña temporal se muestra una sola vez.
  const access = dialog(page, 'Acceso del administrador');
  await expect(access).toBeVisible();
  await expect(access.getByText(clinic.admin.email)).toBeVisible();
  const temporaryPassword = (await access.getByTestId('temporary-password').textContent()).trim();
  expect(temporaryPassword.length).toBeGreaterThanOrEqual(8);
  await shot(page, `${shotName}-contrasena-temporal`);
  await access.getByRole('button', { name: 'Ya la guardé' }).click();
  await expect(access).toBeHidden();
  await expect(row(page, clinic.name)).toBeVisible();
  return temporaryPassword;
};

test('el usuario de la plataforma entra y ve Clínicas', async () => {
  await login(page, platformUser());
  await openPage(page, '/platform/clinics', 'Clínicas');
  await shot(page, '01-plataforma-clinicas');
});

test('crea la clínica A con su primer administrador', async () => {
  const temporaryPassword = await createClinic('a', '02-plataforma-nueva-clinica-a');
  writeState({ tempPasswordA: temporaryPassword });
});

test('crea la clínica B con su primer administrador', async () => {
  const temporaryPassword = await createClinic('b', '03-plataforma-nueva-clinica-b');
  writeState({ tempPasswordB: temporaryPassword });
  await shot(page, '04-plataforma-clinicas-creadas');
});

test('edita los datos de la clínica A', async () => {
  await rowAction(page, row(page, CLINICS.a.name), 'Editar');
  const form = dialog(page, 'Editar clínica');
  await expect(field(form, 'Nombre de la clínica')).toHaveValue(CLINICS.a.name);
  // Al editar no se pide el primer administrador.
  await expect(form.getByText('Primer administrador')).toHaveCount(0);
  await field(form, 'Ciudad').fill('Envigado');
  await shot(page, '05-plataforma-editar-clinica-a');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, CLINICS.a.name)).toContainText('Envigado');
});

test('suspende y reactiva la clínica B', async () => {
  await rowAction(page, row(page, CLINICS.b.name), 'Suspender');
  await expect(page.getByRole('dialog', { name: `¿Suspender la clínica ${CLINICS.b.name}?` })).toBeVisible();
  await shot(page, '06-plataforma-confirmar-suspension');
  await confirm(page, 'Suspender');
  await expect(row(page, CLINICS.b.name)).toContainText('Suspendida');
  await shot(page, '07-plataforma-clinica-b-suspendida');

  // Con la clínica suspendida, su administrador no puede entrar (en otra sesión del navegador).
  const other = await page.context().browser().newContext();
  const blocked = await other.newPage();
  await blocked.goto('/login');
  await field(blocked, 'Correo').fill(CLINICS.b.admin.email);
  await field(blocked, 'Contraseña').fill(readState().tempPasswordB);
  await blocked.getByRole('button', { name: 'Ingresar' }).click();
  // Respuesta uniforme (DEC-003): no dice que la clínica está suspendida.
  await expect(blocked.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos.' })).toBeVisible();
  await expect(blocked).toHaveURL(/\/login/);
  await shot(blocked, '07b-plataforma-clinica-suspendida-no-entra');
  await other.close();

  await rowAction(page, row(page, CLINICS.b.name), 'Reactivar');
  await confirm(page, 'Reactivar');
  await expect(row(page, CLINICS.b.name)).toContainText('Activa');
  await shot(page, '08-plataforma-clinica-b-reactivada');
});
