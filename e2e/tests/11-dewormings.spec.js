// Desparasitación en la clínica A (ADR-0021): la administradora crea un antiparasitario (medicamento en
// tabletas) y registra su entrada con un lote; la veterinaria desparasita a la mascota con ese lote
// (interna, 1 tableta, próxima fecha en 3 días), la guarda y la cierra en un paso: el stock del lote baja
// y la ficha muestra la sección "Desparasitaciones". Con los recordatorios activos (archivo 10), la
// revisión crea el aviso de la próxima desparasitación con el envío simulado.
import { expect, test } from '@playwright/test';
import { bogotaDate, dialog, expectToast, field, login, logout, openPage, pickOption, readState, row, rowAction, shot, typeDate } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let page;
let state;
let names;

test.beforeAll(async ({ browser }) => {
  state = readState();
  names = { product: `Milbemax ${state.run}`, lot: `M${state.run}`, supplier: `Antiparasitarios ${state.run}` };
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

/** Campo de fecha de MUI X dentro de una fila de la lista editable. */
const typeDateIn = async (group, text) => {
  await group.click({ position: { x: 16, y: 16 } });
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text.replace(/\D/g, ''), { delay: 60 });
  await page.keyboard.press('Tab');
};

const openProduct = async () => {
  await openPage(page, '/inventory/products', 'Productos');
  await rowAction(page, row(page, names.product), 'Ver ficha');
  const detail = dialog(page, names.product);
  await expect(detail).toBeVisible();
  return detail;
};

test('la administradora crea el antiparasitario y su entrada con un lote de 5 tabletas', async () => {
  await openPage(page, '/inventory/products', 'Productos');
  await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
  const product = dialog(page, 'Nuevo producto');
  await pickOption(page, product, 'Tipo', 'Medicamento');
  await pickOption(page, product, 'Unidad', 'Tableta');
  await field(product, 'Nombre').fill(names.product);
  await product.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(product).toBeHidden();
  await expect(row(page, names.product)).toBeVisible();

  await openPage(page, '/inventory/entries', 'Entradas');
  await page.getByRole('button', { name: 'Nueva entrada' }).first().click();
  const entry = dialog(page, 'Nueva entrada');
  await field(entry, 'Proveedor').fill(names.supplier);
  const products = entry.getByRole('combobox', { name: 'Producto', exact: true });
  await products.nth(0).click();
  await products.nth(0).fill(names.product);
  await page.getByRole('option').filter({ hasText: names.product }).first().click();
  await entry.getByRole('textbox', { name: 'Lote', exact: true }).nth(0).fill(names.lot);
  await typeDateIn(entry.getByRole('group', { name: 'Vencimiento', exact: true }).nth(0), bogotaDate(300));
  await entry.getByRole('textbox', { name: /^Cantidad/ }).nth(0).fill('5');
  await entry.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(entry).toBeHidden();

  const detail = await openProduct();
  await expect(detail.getByText(`Lote ${names.lot} · 5 Tableta`)).toBeVisible();
  await page.keyboard.press('Escape');
});

test('la veterinaria desparasita con el lote del inventario y al cerrar se descuenta la tableta', async () => {
  await logout(page);
  await login(page, { email: state.vetA.email, password: state.vetA.password });
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const pet = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await pet.getByRole('button', { name: 'Registrar desparasitación' }).click();
  const form = dialog(page, 'Registrar desparasitación');
  await expect(form.getByRole('radio', { name: 'Interna', exact: true })).toBeChecked();
  // La próxima fecha la sugiere el servidor (interna: 90 días); aquí se cambia a 3 días para el aviso.
  await expect(form.getByText(/^Sugerida: /)).toBeVisible();
  await pickOption(page, form, 'Lote del inventario', names.product, names.lot);
  await expect(form.getByText(/^Disponible: 5/)).toBeVisible();
  await field(form, 'Cantidad usada').fill('1');
  await field(form, 'Dosis indicada').fill('1 tableta de 5 a 25 kg');
  await typeDate(page, form, 'Próxima desparasitación', bogotaDate(3));
  await shot(page, '111-a-vet-desparasitacion-con-lote');
  await form.getByRole('button', { name: 'Guardar y cerrar' }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Desparasitación cerrada.');

  const section = pet.getByText('Desparasitaciones', { exact: true });
  await expect(section).toBeVisible();
  await expect(pet.getByText(new RegExp(`Interna · ${names.product}`)).first()).toBeVisible();
  await shot(page, '112-a-vet-ficha-con-desparasitaciones');
  await page.keyboard.press('Escape');

  const detail = await openProduct();
  await expect(detail.getByText(`Lote ${names.lot} · 4 Tableta`)).toBeVisible();
  await expect(detail.getByText(/Desparasitación aplicada/).first()).toBeVisible();
  await shot(page, '113-a-vet-stock-despues-de-desparasitar');
  await page.keyboard.press('Escape');
});

test('la revisión de recordatorios crea el aviso de la próxima desparasitación', async () => {
  await logout(page);
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
  await openPage(page, '/clinical/reminders', 'Recordatorios');
  await page.getByRole('button', { name: 'Revisar ahora' }).click();
  await expectToast(page, 'Revisión hecha:');
  const reminder = row(page, state.petA.name).filter({ hasText: 'Desparasitación' }).first();
  await expect(reminder).toBeVisible();
  await expect(reminder.getByText(/^(Enviado|Pendiente)$/)).toBeVisible();
  if (await reminder.getByText('Enviado').count()) {
    await rowAction(page, reminder, 'Ver mensaje');
    const message = dialog(page, 'Mensaje del recordatorio');
    await expect(message.getByText(/le toca la desparasitación el/)).toBeVisible();
    await shot(page, '114-a-admin-mensaje-desparasitacion');
    await message.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  }
  await shot(page, '115-a-admin-recordatorios-desparasitacion');
});

test('la administradora descarga el carnet de vacunas y desparasitación en PDF desde la ficha', async () => {
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const pet = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await expect(pet.getByText('Carnet de vacunas', { exact: true })).toBeVisible();
  await shot(page, '116-a-admin-ficha-con-carnet-en-pdf');
  const pdfResponse = page.waitForResponse((response) => response.url().includes('/get_vaccination_card_pdf'));
  const download = page.waitForEvent('download');
  await pet.getByRole('button', { name: 'Carnet en PDF' }).click();
  const response = await pdfResponse;
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect(response.headers()['content-disposition']).toMatch(/^attachment; filename="carnet-\d+-[a-z0-9-]+\.pdf"$/);
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^carnet-\d+-[a-z0-9-]+\.pdf$/);
  await page.keyboard.press('Escape');
});
