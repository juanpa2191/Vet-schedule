// Carga del inventario inicial desde Excel en la clínica A (fase 11, bloque C): la administradora
// descarga la plantilla, sube un archivo con un lote vencido y ve el error de la fila sin que se guarde
// nada; corrige y confirma: se crean los productos y una entrada "Inventario inicial" con su stock.
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { dialog, expectToast, login, openPage, readState, row, shot } from '../support/helpers.js';

// exceljs ya está instalado en el servidor (lo usa la carga); el recorrido lo toma de ahí para armar el archivo.
const ExcelJS = createRequire(new URL('../../server/package.json', import.meta.url))('exceljs');

test.describe.configure({ mode: 'serial' });

let page;
let state;
let names;

const HEADERS = ['Código', 'Nombre', 'Presentación', 'Tipo', 'Unidad', 'Stock mínimo', 'Precio de venta con IVA', 'IVA', 'Vacuna del catálogo', 'Lote', 'Vencimiento', 'Cantidad', 'Costo unitario'];

const xlsx = async (rows) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Productos');
  sheet.addRow(HEADERS);
  for (const values of rows) sheet.addRow(values);
  return { name: 'inventario-inicial.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await workbook.xlsx.writeBuffer()) };
};

test.beforeAll(async ({ browser }) => {
  state = readState();
  names = { medication: `Meloxicam ${state.run}`, retail: `Collar M ${state.run}` };
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

test('descarga la plantilla, ve el error de la fila y carga el inventario corregido', async () => {
  await openPage(page, '/inventory/entries', 'Entradas');
  await page.getByRole('button', { name: 'Cargar desde Excel' }).click();
  const form = dialog(page, 'Cargar inventario desde Excel');

  const download = page.waitForEvent('download');
  await form.getByRole('button', { name: 'Descargar plantilla' }).click();
  expect((await download).suggestedFilename()).toBe('plantilla-inventario.xlsx');

  const input = form.getByLabel('Archivo de Excel del inventario');
  const good = [`MEL-${state.run}`, names.medication, '15 mg', 'Medicamento', 'Tableta', 5, 1800, '19 %', null, `ML-${state.run}`, '31/12/2030', 40, 900];
  await input.setInputFiles(await xlsx([good, [null, names.retail, null, 'Venta', 'Unidad', null, 45000, '19 %', null, `X-${state.run}`, '01/01/2020', 3, null]]));
  await expect(form.getByText('Fila 3, Vencimiento: la fecha ya pasó: un lote vencido no entra al inventario.')).toBeVisible();
  await expect(form.getByText(/El archivo tiene/)).toBeVisible();
  await expect(form.getByRole('button', { name: 'Cargar inventario' })).toHaveCount(0);
  await shot(page, '96-a-admin-carga-excel-con-error');

  await input.setInputFiles(await xlsx([good, [null, names.retail, null, 'Venta', 'Unidad', null, 45000, '19 %', null, null, null, 3, null]]));
  const preview = form.getByTestId('import-preview');
  await expect(preview.getByText('2 lotes · 2 productos nuevos · 0 productos existentes · 43.00 unidades')).toBeVisible();
  await shot(page, '97-a-admin-carga-excel-vista-previa');
  await form.getByRole('button', { name: 'Cargar inventario' }).click();
  await expectToast(page, 'Inventario cargado: 2 productos nuevos y 2 lotes.');
  await expect(form).toBeHidden();
  await expect(row(page, 'Inventario inicial').first()).toBeVisible();

  await openPage(page, '/inventory/products', 'Productos');
  await expect(row(page, names.medication)).toBeVisible();
  await expect(row(page, names.retail)).toBeVisible();
  await shot(page, '98-a-admin-productos-cargados');
});
