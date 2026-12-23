// Inventario de la clínica A (ADR-0016): la administradora crea un producto vacuna ligado al catálogo y
// un medicamento, registra una entrada de compra con lotes y vencimientos, ve las alertas, registra una
// salida y una baja, e intenta anular la entrada ya consumida. Después la veterinaria vacuna eligiendo
// el lote del inventario, y al cerrar la vacunación se descuenta una dosis.
import { expect, test } from '@playwright/test';
import { bogotaDate, dialog, expectToast, field, login, logout, openPage, pickOption, readState, row, rowAction, shot } from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

let page;
let state;
let names;

test.beforeAll(async ({ browser }) => {
  state = readState();
  names = {
    vaccine: `Nobivac Rabia ${state.run}`,
    medication: `Amoxicilina 500 ${state.run}`,
    vaccineLot: `R${state.run}`,
    medicationLot: `A${state.run}`,
    supplier: `Distribuciones Vet ${state.run}`
  };
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

/** Campo de fecha de MUI X dentro de una fila de la lista editable (varias filas tienen la misma etiqueta). */
const typeDateIn = async (group, text) => {
  await group.click({ position: { x: 16, y: 16 } });
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text.replace(/\D/g, ''), { delay: 60 });
  await page.keyboard.press('Tab');
};

const openProduct = async (name) => {
  await openPage(page, '/inventory/products', 'Productos');
  await rowAction(page, row(page, name), 'Ver ficha');
  const detail = dialog(page, name);
  await expect(detail).toBeVisible();
  return detail;
};

test('crea un producto vacuna ligado al catálogo y un medicamento', async () => {
  await openPage(page, '/inventory/products', 'Productos');
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  let form = dialog(page, 'Nuevo producto');
  await pickOption(page, form, 'Tipo', 'Vacuna');
  await pickOption(page, form, 'Unidad', 'Dosis');
  await field(form, 'Nombre').fill(names.vaccine);
  await field(form, 'Laboratorio o marca (opcional)').fill('MSD');
  await pickOption(page, form, 'Vacuna del catálogo (opcional)', 'Rabia');
  await field(form, 'Stock mínimo (opcional)').fill('5');
  await shot(page, '60-a-admin-nuevo-producto-vacuna');
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(row(page, names.vaccine)).toBeVisible();

  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  form = dialog(page, 'Nuevo producto');
  await pickOption(page, form, 'Tipo', 'Medicamento');
  await pickOption(page, form, 'Unidad', 'Tableta');
  await field(form, 'Nombre').fill(names.medication);
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(row(page, names.medication)).toBeVisible();
  await shot(page, '61-a-admin-productos');
});

test('registra una entrada de compra con dos lotes', async () => {
  await openPage(page, '/inventory/entries', 'Entradas');
  await page.getByRole('button', { name: 'Nueva entrada' }).first().click();
  const form = dialog(page, 'Nueva entrada');
  await field(form, 'Proveedor').fill(names.supplier);
  await field(form, 'Número de factura (opcional)').fill(`FE-${state.run}`);

  const products = form.getByRole('combobox', { name: 'Producto', exact: true });
  const lots = form.getByRole('textbox', { name: 'Lote', exact: true });
  const expiries = form.getByRole('group', { name: 'Vencimiento', exact: true });
  const quantities = form.getByRole('textbox', { name: /^Cantidad/ });

  await products.nth(0).click();
  await products.nth(0).fill(names.vaccine);
  await page.getByRole('option').filter({ hasText: names.vaccine }).first().click();
  await lots.nth(0).fill(names.vaccineLot);
  await typeDateIn(expiries.nth(0), bogotaDate(200));
  await quantities.nth(0).fill('3');

  await form.getByRole('button', { name: 'Agregar producto' }).click();
  await products.nth(1).click();
  await products.nth(1).fill(names.medication);
  await page.getByRole('option').filter({ hasText: names.medication }).first().click();
  await lots.nth(1).fill(names.medicationLot);
  // Vence dentro de 30 días: queda en "Por vencer" (alerta a 60 días).
  await typeDateIn(expiries.nth(1), bogotaDate(30));
  await quantities.nth(1).fill('20');
  await form.getByRole('textbox', { name: 'Costo unitario' }).nth(1).fill('1500');
  await shot(page, '62-a-admin-nueva-entrada');
  await form.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, names.supplier)).toBeVisible();
  await shot(page, '63-a-admin-entradas');
});

test('el listado y el inicio muestran las alertas de stock bajo y por vencer', async () => {
  await openPage(page, '/inventory/products', 'Productos');
  await expect(row(page, names.vaccine).getByText('Stock bajo')).toBeVisible();
  await expect(row(page, names.medication).getByText('Por vencer')).toBeVisible();
  await shot(page, '64-a-admin-productos-con-alertas');

  await openPage(page, '/dashboard', `Hola, ${state.clinics.a.admin.name}`);
  await expect(page.getByText('1 con stock bajo')).toBeVisible();
  await expect(page.getByText('1 por vencer')).toBeVisible();
  await shot(page, '65-a-admin-inicio-con-alertas');
});

test('registra una salida y una baja desde la ficha del producto', async () => {
  const detail = await openProduct(names.medication);
  await expect(detail.getByText(`Lote ${names.medicationLot} · 20 Tableta`)).toBeVisible();

  await detail.getByRole('button', { name: 'Registrar salida' }).click();
  let form = dialog(page, 'Registrar salida');
  await form.getByRole('radio', { name: 'Consumo interno' }).check();
  await field(form, 'Cantidad (Tableta)').fill('2');
  await shot(page, '66-a-admin-registrar-salida');
  await form.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(detail.getByText(`Lote ${names.medicationLot} · 18 Tableta`)).toBeVisible();

  await detail.getByRole('button', { name: 'Ajuste o baja' }).click();
  form = dialog(page, 'Ajuste o baja');
  await form.getByRole('radio', { name: /^Baja/ }).check();
  await field(form, 'Cantidad (Tableta)').fill('1');
  await field(form, 'Motivo').fill('Blíster dañado');
  await form.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(detail.getByText(`Lote ${names.medicationLot} · 17 Tableta`)).toBeVisible();
  await expect(detail.getByText('Blíster dañado')).toBeVisible();
  await shot(page, '67-a-admin-ficha-del-producto');
  await page.keyboard.press('Escape');
});

test('no deja anular una entrada cuyas cantidades ya salieron', async () => {
  await openPage(page, '/inventory/entries', 'Entradas');
  await rowAction(page, row(page, names.supplier), 'Ver detalle');
  const detail = dialog(page, /^Entrada del /);
  await expect(detail.getByText(names.vaccine, { exact: false })).toBeVisible();
  await detail.getByRole('button', { name: 'Anular entrada' }).click();
  await field(detail, 'Motivo de la anulación').fill('Factura con error');
  await detail.getByRole('button', { name: 'Anular', exact: true }).click();
  await expectToast(page, /disponibles/);
  await expect(detail.getByText('Vigente')).toBeVisible();
  await shot(page, '68-a-admin-anular-entrada-consumida');
  await page.keyboard.press('Escape');
});

test('la veterinaria vacuna con el lote del inventario y al cerrar se descuenta una dosis', async () => {
  await logout(page);
  await login(page, { email: state.vetA.email, password: state.vetA.password });
  await openPage(page, '/clinical/pets', 'Mascotas');
  await rowAction(page, row(page, state.petA.name), 'Ver ficha');
  const pet = dialog(page, new RegExp(`^${state.petA.name} · historia \\d+$`));
  await pet.getByRole('button', { name: 'Registrar vacuna' }).click();
  const form = dialog(page, 'Registrar vacuna');
  await pickOption(page, form, 'Vacuna del catálogo', 'Rabia');
  // La vacuna tiene un producto en el inventario: se elige el lote, no se escribe.
  await expect(form.getByRole('textbox', { name: 'Laboratorio' })).toHaveCount(0);
  await pickOption(page, form, 'Lote del inventario', names.vaccineLot);
  await shot(page, '69-a-vet-vacuna-con-lote-del-inventario');
  await form.getByRole('button', { name: 'Guardar y cerrar' }).click();
  await expect(form).toBeHidden();
  await page.keyboard.press('Escape');

  const detail = await openProduct(names.vaccine);
  await expect(detail.getByText(`Lote ${names.vaccineLot} · 2 Dosis`)).toBeVisible();
  await expect(detail.getByText(/Vacuna aplicada/)).toBeVisible();
  await shot(page, '70-a-vet-stock-despues-de-vacunar');
  await page.keyboard.press('Escape');

  await openPage(page, '/inventory/movements', 'Movimientos');
  await expect(row(page, names.vaccine).filter({ hasText: 'Vacuna aplicada' })).toBeVisible();
  await expect(row(page, names.medication).filter({ hasText: 'Baja' })).toBeVisible();
  await shot(page, '71-a-vet-movimientos');
});
