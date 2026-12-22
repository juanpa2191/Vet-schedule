// El administrador sembrado de la primera clínica (SEED_ADMIN_*) sigue entrando y ve solo su clínica.
import { expect, test } from '@playwright/test';
import { field, login, openPage, readState, row, seedAdminUser, shot } from '../support/helpers.js';

test('el administrador sembrado entra y ve su propia clínica', async ({ page }) => {
  const state = readState();
  await login(page, seedAdminUser());
  await expect(page.getByRole('dialog', { name: 'Cambia tu contraseña' })).toHaveCount(0);
  await shot(page, '50-seed-admin-inicio');

  // El token de acceso dura 15 minutos: sin él, la cookie de renovación debe mantener la sesión.
  await page.context().clearCookies({ name: 'token' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cuenta' })).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);

  await openPage(page, '/admin/clinicSettings', 'Datos de la clínica');
  await expect(field(page, 'Nombre de la clínica')).not.toHaveValue(state.clinics.a.name);
  await expect(field(page, 'Nombre de la clínica')).not.toHaveValue(state.clinics.b.name);
  await shot(page, '51-seed-admin-datos-de-la-clinica');

  await openPage(page, '/clinical/owners', 'Propietarios');
  await expect(row(page, state.ownerA.name)).toHaveCount(0);
  await expect(row(page, state.ownerB.name)).toHaveCount(0);
  await shot(page, '52-seed-admin-propietarios');

  // El área de la plataforma no es para una clínica: la ruta pide un permiso que no tiene.
  await page.goto('/platform/clinics');
  await expect(page.getByRole('heading', { name: 'Sin acceso' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nueva clínica' })).toHaveCount(0);
  await shot(page, '53-seed-admin-sin-acceso-a-plataforma');
});
