// Caja de la clínica A (ADR-0017): la administradora crea un servicio y un producto de venta con precio,
// abre su turno, cobra desde la ficha de la mascota la consulta cerrada por la veterinaria y el producto
// (efectivo con cambio), descarga el recibo, hace una nota crédito de devolución que vuelve al
// inventario, cierra el turno con el arqueo y revisa la configuración de facturación.
import { expect, test } from '@playwright/test';
import { dialog, expectToast, field, login, openPage, pickOption, readState, row, rowAction, shot } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let page;
let state;
let names;
let saleNumber;

test.beforeAll(async ({ browser }) => {
  state = readState();
  names = { service: `Consulta general ${state.run}`, product: `Collar antipulgas ${state.run}` };
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

test('crea un servicio que se sugiere al cobrar consultas y un producto de venta con precio', async () => {
  await openPage(page, '/admin/services', 'Servicios');
  await page.getByRole('button', { name: 'Nuevo servicio' }).first().click();
  let form = dialog(page, 'Nuevo servicio');
  await field(form, 'Nombre').fill(names.service);
  await field(form, 'Precio con IVA incluido').fill('50000');
  await pickOption(page, form, 'IVA', 'Excluido');
  await pickOption(page, form, 'Se sugiere al cobrar (opcional)', 'Consulta');
  await shot(page, '80-a-admin-nuevo-servicio');
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(row(page, names.service)).toContainText('50.000');

  await openPage(page, '/inventory/products', 'Productos');
  await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
  form = dialog(page, 'Nuevo producto');
  await pickOption(page, form, 'Tipo', 'Producto de venta');
  await field(form, 'Nombre').fill(names.product);
  await field(form, 'Precio de venta con IVA (opcional)').fill('25000');
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();

  await openPage(page, '/inventory/entries', 'Entradas');
  await page.getByRole('button', { name: 'Nueva entrada' }).first().click();
  form = dialog(page, 'Nueva entrada');
  await field(form, 'Proveedor').fill(`Accesorios ${state.run}`);
  const product = form.getByRole('combobox', { name: 'Producto', exact: true }).first();
  await product.click();
  await product.fill(names.product);
  await page.getByRole('option').filter({ hasText: names.product }).first().click();
  await form.getByRole('textbox', { name: /^Cantidad/ }).first().fill('5');
  await form.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(form).toBeHidden();
});

test('abre su turno de caja con la base', async () => {
  await openPage(page, '/billing/cashSessions', 'Caja');
  await expect(page.getByText('No tienes un turno abierto')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir turno' }).click();
  const form = dialog(page, 'Abrir turno de caja');
  await field(form, 'Base (efectivo inicial)').fill('100000');
  await form.getByRole('button', { name: 'Abrir turno' }).click();
  await expectToast(page, 'Turno de caja abierto.');
  await expect(page.getByText(/^Mi turno · abierto el/)).toBeVisible();
  await shot(page, '81-a-admin-turno-abierto');
});

test('cobra desde la ficha de la mascota la consulta cerrada y el producto, en efectivo con cambio', async () => {
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const pet = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await pet.getByRole('button', { name: 'Cobrar' }).click();

  const form = dialog(page, 'Nueva venta');
  await expect(form.getByRole('combobox', { name: 'Propietario', exact: true })).toHaveValue(new RegExp(`^${state.ownerA.name}`));
  // La consulta que cerró la veterinaria aparece por cobrar, con el servicio sugerido.
  const pending = form.getByRole('listitem').filter({ hasText: /^Consulta de/ }).first();
  await expect(pending).toBeVisible();
  await pending.getByRole('button', { name: 'Agregar' }).click();
  await expect(form.getByRole('combobox', { name: 'Servicio o producto', exact: true }).first()).toHaveValue(names.service);

  await form.getByRole('button', { name: 'Agregar línea' }).click();
  await form.getByRole('combobox', { name: 'Tipo', exact: true }).nth(1).click();
  await page.getByRole('option', { name: 'Producto', exact: true }).click();
  const item = form.getByRole('combobox', { name: 'Servicio o producto', exact: true }).nth(1);
  await item.click();
  await item.fill(names.product);
  await page.getByRole('option').filter({ hasText: names.product }).first().click();
  await expect(form.getByText('Total: $ 75.000,00')).toBeVisible();
  await shot(page, '82-a-admin-nueva-venta');
  await form.getByRole('button', { name: 'Guardar y cobrar' }).click();

  const payment = dialog(page, 'Cobrar venta');
  await expect(payment).toBeVisible();
  const amount = field(payment, 'Valor');
  await expect(amount).toHaveValue('75.000,00');
  // Al enfocarlo, el importe cambia de "75.000,00" a "75000,00" para editarlo: se enfoca primero para
  // que fill reemplace el texto ya editable y no lo agregue al final.
  await amount.click();
  await amount.fill('100000');
  await expect(payment.getByText('Cambio: $ 25.000,00')).toBeVisible();
  await shot(page, '83-a-admin-cobrar-venta');
  await payment.getByRole('button', { name: 'Cobrar', exact: true }).click();
  await expectToast(page, /Venta cobrada: RC-\d+\. Cambio: \$ 25\.000,00\./);

  const detail = dialog(page, /^RC-\d+$/);
  await expect(detail.getByText('Pagada')).toBeVisible();
  await expect(detail.getByText('Total: $ 75.000,00')).toBeVisible();
  saleNumber = (await detail.getByRole('heading').first().textContent()).trim().match(/RC-\d+/)[0];
  await shot(page, '84-a-admin-venta-pagada');

  const download = page.waitForEvent('download');
  await detail.getByRole('button', { name: 'Descargar recibo' }).click();
  expect((await download).suggestedFilename()).toBe(`${saleNumber.toLowerCase()}.pdf`);
});

test('una nota crédito devuelve el producto al inventario y el dinero en efectivo', async () => {
  const detail = dialog(page, saleNumber);
  await detail.getByRole('button', { name: 'Nota crédito' }).click();
  const form = dialog(page, `Nota crédito de ${saleNumber}`);
  await field(form, 'Motivo').fill('El collar no le quedó');
  await form.getByRole('checkbox', { name: names.product }).check();
  await expect(form.getByRole('checkbox', { name: 'Vuelve al inventario' })).toBeChecked();
  await shot(page, '85-a-admin-nota-credito');
  await form.getByRole('button', { name: 'Registrar nota crédito' }).click();
  await expectToast(page, /Nota crédito NC-\d+ registrada\./);
  await expect(detail.getByText(/^NC-\d+ · El collar no le quedó/)).toBeVisible();
  await page.keyboard.press('Escape');

  await openPage(page, '/billing/sales', 'Ventas');
  await expect(row(page, saleNumber)).toContainText(state.ownerA.name);
  await shot(page, '86-a-admin-ventas');

  await openPage(page, '/inventory/movements', 'Movimientos');
  await expect(row(page, names.product).filter({ hasText: /Venta/ }).first()).toBeVisible();
  await expect(row(page, names.product).filter({ hasText: /Devolución/ }).first()).toBeVisible();
});

test('cierra el turno con el arqueo: base + efectivo − cambio − devolución', async () => {
  await openPage(page, '/billing/cashSessions', 'Caja');
  await expect(page.getByText('$ 150.000,00').first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar turno' }).click();
  const form = dialog(page, 'Cerrar turno de caja');
  await expect(form.getByText('Efectivo esperado: $ 150.000,00')).toBeVisible();
  await field(form, 'Efectivo contado').fill('150000');
  await shot(page, '87-a-admin-cerrar-turno');
  await form.getByRole('button', { name: 'Cerrar turno' }).click();
  await expectToast(page, 'Turno de caja cerrado.');
  await expect(page.getByText('No tienes un turno abierto')).toBeVisible();
  await expect(row(page, 'Cerrado').first()).toBeVisible();
  await shot(page, '88-a-admin-turnos');
});

test('la configuración de facturación muestra el recibo interno y sus numeraciones', async () => {
  await openPage(page, '/billing/billingSettings', 'Facturación');
  await expect(page.getByText(/emite recibo de caja interno/)).toBeVisible();
  await expect(page.getByText('Recibos de caja')).toBeVisible();
  await expect(page.getByText('Notas crédito internas')).toBeVisible();
  await shot(page, '89-a-admin-facturacion');
});
