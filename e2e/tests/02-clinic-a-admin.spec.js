// Primer ingreso del administrador de la clínica A (contraseña temporal obligatoria de cambiar) y lo
// que configura: un veterinario con tarjeta profesional y firma, un perfil con permisos, un
// propietario con la autorización de datos (Ley 1581) y una mascota con su ficha.
import { expect, test } from '@playwright/test';
import {
  dialog,
  login,
  NEW_PASSWORD,
  openPage,
  pickOption,
  readState,
  row,
  rowAction,
  selectOption,
  shot,
  signaturePng,
  VET_PASSWORD,
  writeState
} from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let page;
let state;

test.beforeAll(async ({ browser }) => {
  state = readState();
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page.close();
});

test('primer ingreso: el cambio de la contraseña temporal no se puede saltar', async () => {
  const { admin } = state.clinics.a;
  await login(page, { email: admin.email, password: state.tempPasswordA });

  const forced = dialog(page, 'Cambia tu contraseña');
  await expect(forced).toBeVisible();
  await expect(forced.getByText('Tu contraseña es temporal. Cámbiala para continuar.')).toBeVisible();
  // Sin ✕ ni Cancelar, y Esc no lo cierra.
  await expect(forced.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
  await expect(forced.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(forced).toBeVisible();
  await shot(page, '10-a-admin-cambio-obligatorio');

  await forced.getByLabel('Contraseña temporal', { exact: true }).fill(state.tempPasswordA);
  await forced.getByLabel('Contraseña nueva', { exact: true }).fill(NEW_PASSWORD);
  await forced.getByLabel('Repite la contraseña nueva', { exact: true }).fill(NEW_PASSWORD);
  await forced.getByRole('button', { name: 'Cambiar y continuar' }).click();
  await expect(forced).toBeHidden();
  writeState({ passwordA: NEW_PASSWORD });

  // La app sigue: el inicio carga sin el diálogo.
  await openPage(page, '/admin/clinicSettings', 'Datos de la clínica');
  await expect(page.getByLabel('Nombre de la clínica')).toHaveValue(state.clinics.a.name);
  await shot(page, '11-a-admin-datos-de-la-clinica');
});

test('crea un veterinario con tarjeta profesional y le carga la firma', async () => {
  const vet = { name: 'Valeria', lastname: `Veterinaria ${state.run}`, email: `vet.a.${state.run}@e2e.local`, card: `TP-${state.run}` };
  await openPage(page, '/security/users', 'Usuarios');
  await page.getByRole('button', { name: 'Nuevo usuario' }).first().click();
  const form = dialog(page, 'Nuevo usuario');
  await form.getByLabel('Nombre', { exact: true }).fill(vet.name);
  await form.getByLabel('Apellido', { exact: true }).fill(vet.lastname);
  await form.getByLabel('Correo', { exact: true }).fill(vet.email);
  await selectOption(page, form, 'Perfil', 'Veterinario');
  await form.getByLabel('Tarjeta profesional (opcional)').fill(vet.card);
  await form.getByLabel('Contraseña', { exact: true }).fill(VET_PASSWORD);
  await shot(page, '12-a-admin-nuevo-veterinario');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, vet.email)).toContainText('Veterinario');
  writeState({ vetA: { ...vet, password: VET_PASSWORD } });

  // La firma se sube desde la edición del usuario y sale en la fórmula médica.
  await rowAction(page, row(page, vet.email), 'Editar');
  const edit = dialog(page, 'Editar usuario');
  await expect(edit.getByLabel('Correo', { exact: true })).toHaveValue(vet.email);
  await expect(edit.getByText('Sin firma cargada')).toBeVisible();
  await edit.getByLabel('Archivo de la firma').setInputFiles({ name: 'firma.png', mimeType: 'image/png', buffer: signaturePng() });
  await expect(edit.getByRole('img', { name: 'Firma del usuario' })).toBeVisible();
  await shot(page, '13-a-admin-firma-del-veterinario');
  await edit.getByRole('button', { name: 'Cancelar' }).click();
  await expect(edit).toBeHidden();
  await shot(page, '14-a-admin-usuarios');
});

test('crea un perfil y le asigna permisos', async () => {
  const profile = `Recepción ${state.run}`;
  await openPage(page, '/security/profiles', 'Perfiles');
  // Los tres perfiles base de la clínica nueva.
  for (const base of ['Administrador', 'Veterinario', 'Auxiliar']) await expect(row(page, base).first()).toBeVisible();
  await page.getByRole('button', { name: 'Nuevo perfil' }).first().click();
  const form = dialog(page, 'Nuevo perfil');
  await form.getByLabel('Nombre', { exact: true }).fill(profile);
  await form.getByLabel('Descripción').fill('Atiende la recepción y la agenda');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, profile)).toBeVisible();

  await rowAction(page, row(page, profile), 'Permisos');
  const permissions = dialog(page, `Permisos del perfil ${profile}`);
  await expect(permissions.getByRole('checkbox', { name: 'Propietarios', exact: true })).toBeVisible();
  await permissions.getByRole('checkbox', { name: 'Propietarios', exact: true }).check();
  await permissions.getByRole('checkbox', { name: 'Agenda', exact: true }).check();
  await shot(page, '15-a-admin-permisos-del-perfil');
  await permissions.getByRole('button', { name: 'Guardar' }).click();
  await expect(permissions).toBeHidden();

  // Al abrirlo otra vez, los permisos quedaron guardados.
  await rowAction(page, row(page, profile), 'Permisos');
  const again = dialog(page, `Permisos del perfil ${profile}`);
  await expect(again.getByRole('checkbox', { name: 'Propietarios', exact: true })).toBeChecked();
  await again.getByRole('button', { name: 'Cancelar' }).click();
  await shot(page, '16-a-admin-perfiles');
});

test('registra un propietario con la autorización de datos (Ley 1581)', async () => {
  const owner = { name: `Olga Propietaria A ${state.run}`, document: `10${state.run}`, mobile: '3001234567' };
  await openPage(page, '/clinical/owners', 'Propietarios');
  await page.getByRole('button', { name: 'Nuevo propietario' }).first().click();
  const form = dialog(page, 'Nuevo propietario');
  await form.getByLabel('Número de documento').fill(owner.document);
  await form.getByLabel('Nombre o razón social').fill(owner.name);
  await form.getByLabel('Móvil', { exact: true }).fill(owner.mobile);
  await expect(form.getByText('Autorización de datos (Ley 1581)')).toBeVisible();
  await form.getByRole('radio', { name: 'Formato en papel firmado' }).check();
  await form.getByRole('checkbox', { name: 'WhatsApp' }).check();
  await shot(page, '17-a-admin-nuevo-propietario');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, owner.name)).toContainText('Vigente: WhatsApp');
  writeState({ ownerA: owner });

  await rowAction(page, row(page, owner.name), 'Ver ficha');
  const detail = dialog(page, owner.name);
  await expect(detail.getByText('Autorización de datos')).toBeVisible();
  await expect(detail.getByText('Vigente: WhatsApp')).toBeVisible();
  await shot(page, '18-a-admin-ficha-del-propietario');
  await detail.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(detail).toBeHidden();
});

test('registra una mascota del propietario y abre su ficha', async () => {
  const { ownerA } = readState();
  const pet = { name: `Firulais ${state.run}` };
  await openPage(page, '/clinical/pets', 'Mascotas');
  await page.getByRole('button', { name: 'Nueva mascota' }).first().click();
  const form = dialog(page, 'Nueva mascota');
  await pickOption(page, form, 'Propietario', ownerA.document, ownerA.name);
  await form.getByLabel('Nombre', { exact: true }).fill(pet.name);
  await pickOption(page, form, 'Especie', 'Perro');
  await pickOption(page, form, 'Raza (opcional)', 'Criollo');
  await form.getByLabel('Color (opcional)').fill('Café');
  await shot(page, '19-a-admin-nueva-mascota');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, pet.name)).toContainText('Perro · Criollo');
  writeState({ petA: pet });

  await rowAction(page, row(page, pet.name), 'Ver ficha');
  const detail = dialog(page, new RegExp(`^${pet.name} · historia \\d+$`));
  await expect(detail).toBeVisible();
  await expect(detail.getByText(ownerA.name)).toBeVisible();
  await expect(detail.getByText('Historia clínica')).toBeVisible();
  await expect(detail.getByText('Todavía no tiene registros clínicos.')).toBeVisible();
  await shot(page, '20-a-admin-ficha-de-la-mascota');
  await detail.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(detail).toBeHidden();
});
