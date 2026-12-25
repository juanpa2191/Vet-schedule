// Carga del inventario inicial desde Excel (fase 11, bloque C): la plantilla se lee de vuelta, la vista
// previa no escribe, confirmar es todo o nada con una sola entrada y bloquea la clínica y los productos
// existentes; un producto existente no cambia.
import { jest } from "@jest/globals";
import ExcelJS from "exceljs";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../src/modules/inventory/stockMovements/inventoryImport.service.js");
const { IMPORT_COLUMNS } = await import("../../../src/modules/inventory/stockMovements/inventoryImportTerms.js");

const CLINIC = testId(900);
const ADMIN = testId(1);
const EXISTING = testId(80);
const ctx = { useId: ADMIN, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";

const workbookFile = async (rows, { headers = IMPORT_COLUMNS.map((column) => column.header), sheetName = "Productos" } = {}) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer()).toString("base64");
};
// Código, Nombre, Presentación, Tipo, Unidad, Stock mínimo, Precio, IVA, Vacuna, Lote, Vencimiento, Cantidad, Costo
const ROWS = [
  ["AMX-500", "Amoxicilina", "500 mg", "Medicamento", "Tableta", 10, 1200, "19 %", null, "A1", new Date(Date.UTC(2028, 0, 31)), 100, 800],
  ["AMX-500", "Amoxicilina", "500 mg", "Medicamento", "Tableta", 10, 1200, "19 %", null, "A2", "30/06/2028", "50", "800"],
  [null, "Collar antipulgas", "Talla M", "Venta", "Unidad", null, "45.000", "19 %", null, null, null, 12, null],
  ["GAS-01", "Gasas", "10x10", "Insumo", "Caja", null, null, null, null, "G-7", "15/03/2028", 5, null],
];

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_inventory_expiry_days: 60 });
  prismaMock.tbl_vaccines.findMany.mockResolvedValue([]);
  prismaMock.tbl_stock_entries.findUnique.mockResolvedValue(null);
  prismaMock.tbl_products.findMany.mockResolvedValue([
    { prd_id: EXISTING, prd_name: "Gasas", prd_code: "GAS-01", prd_presentation: "10x10", prd_tracks_lots: true, sta_id: 1 },
  ]);
  // El lote interno de un producto sin lotes se crea con el producto; los demás lotes son nuevos.
  prismaMock.tbl_product_lots.findFirst.mockImplementation(({ where }) => Promise.resolve(where.plt_is_default ? { plt_id: testId(91), prd_id: where.prd_id } : null));
});

describe("plantilla", () => {
  it("trae las columnas de la carga, las listas de tipo, unidad e IVA y se puede volver a leer", async () => {
    prismaMock.tbl_vaccines.findMany.mockResolvedValue([{ vcn_name: "Nobivac Rabia" }]);
    const buffer = await service.buildImportTemplate(ctx);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.getWorksheet("Productos");
    expect(sheet.getRow(1).values.slice(1)).toEqual(IMPORT_COLUMNS.map((column) => column.header));
    expect(sheet.getCell("D2").dataValidation).toMatchObject({ type: "list" });
    expect(workbook.getWorksheet("Instrucciones").getCell("A1").value).toMatch(/inventario inicial/);
    expect(workbook.getWorksheet("Listas").getCell("D1").value).toBe("Nobivac Rabia");
    await expect(service.readImportRows(buffer)).rejects.toMatchObject({ statusCode: 400, message: "El archivo no tiene filas para cargar." });
  });
});

describe("vista previa", () => {
  it("cuenta productos nuevos y existentes, lotes y unidades sin escribir", async () => {
    const result = await service.previewImport({ file: await workbookFile(ROWS) }, ctx);
    expect(result.errorCount).toBe(0);
    expect(result.summary).toEqual({ rows: 4, newProducts: 2, existingProducts: 1, units: "167.00" });
    expect(result.lines.map((line) => [line.name, line.isNew, line.lotNumber, line.expiryDate])).toEqual([
      ["Amoxicilina", true, "A1", "2028-01-31"],
      ["Amoxicilina", true, "A2", "2028-06-30"],
      ["Collar antipulgas", true, null, null],
      ["Gasas", false, "G-7", "2028-03-15"],
    ]);
    expect(prismaMock.tbl_products.create).not.toHaveBeenCalled();
    expect(prismaMock.tbl_stock_entries.create).not.toHaveBeenCalled();
  });

  it("un medicamento sin lote o un producto de venta con lote son errores de la fila", async () => {
    const rows = [
      ["", "Meloxicam", "", "Medicamento", "Tableta", null, null, null, null, null, null, 4, null],
      ["", "Snack", "", "Venta", "Unidad", null, null, null, null, "L1", "31/12/2028", 4, null],
    ];
    const result = await service.previewImport({ file: await workbookFile(rows) }, ctx);
    expect(result.errors).toEqual([
      { row: 2, column: "Lote", message: "este producto maneja lotes: escribe el lote y su vencimiento." },
      { row: 3, column: "Lote", message: "este producto no maneja lotes: deja vacíos el lote y el vencimiento." },
    ]);
  });

  it("rechaza lo que no es un .xlsx, un archivo sin las columnas y más de 1.000 filas", async () => {
    await expect(service.previewImport({ file: Buffer.from("nombre;cantidad").toString("base64") }, ctx)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/no es un Excel/) });
    await expect(service.previewImport({ file: await workbookFile(ROWS, { headers: ["Producto", "Cantidad"] }) }, ctx)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/columnas de la plantilla/) });
    const many = Array.from({ length: 1001 }, (_v, index) => ["", `Producto ${index}`, "", "Venta", "Unidad", null, null, null, null, null, null, 1, null]);
    await expect(service.previewImport({ file: await workbookFile(many) }, ctx)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/más de 1\.000 filas/) });
  });
});

describe("confirmar", () => {
  it("bloquea la clínica y los productos existentes, crea los nuevos y una sola entrada con todo el stock", async () => {
    const result = await service.confirmImport({ file: await workbookFile(ROWS), fileName: "inventario.xlsx", ctx, idempotencyKey: KEY });
    expect(result.message).toBe("Inventario cargado: 2 productos nuevos y 4 lotes.");
    const locks = prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0]);
    expect(locks[0]).toMatch(/FROM tbl_clinics .* FOR UPDATE/);
    expect(locks[1]).toMatch(/FROM tbl_products .* FOR UPDATE/);
    const created = prismaMock.tbl_products.create.mock.calls.map((call) => call[0].data);
    expect(created.map((row) => [row.prd_name, row.prd_type, row.prd_tracks_lots, row.prd_code, row.prd_sale_price])).toEqual([
      ["Amoxicilina", "MEDICATION", true, "AMX-500", "1200.00"],
      ["Collar antipulgas", "RETAIL", false, null, "45000.00"],
    ]);
    expect(prismaMock.tbl_products.update).not.toHaveBeenCalled();
    expect(prismaMock.tbl_stock_entries.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.tbl_stock_entries.create.mock.calls[0][0].data).toMatchObject({ sen_supplier: "Inventario inicial", sen_notes: "Carga desde Excel: inventario.xlsx", sen_idempotency_key: KEY });
    const movements = prismaMock.tbl_stock_movements.create.mock.calls.map((call) => call[0].data);
    expect(movements.map((row) => [row.smv_type, row.smv_quantity])).toEqual([
      ["ENTRY", "100.00"],
      ["ENTRY", "50.00"],
      ["ENTRY", "12.00"],
      ["ENTRY", "5.00"],
    ]);
    expect(movements[3].prd_id).toBe(EXISTING);
  });

  it("con un error no guarda nada y devuelve los errores fila por fila", async () => {
    const rows = [...ROWS, ["", "Vencido", "", "Insumo", "Caja", null, null, null, null, "V1", "01/01/2020", 1, null]];
    await expect(service.confirmImport({ file: await workbookFile(rows), fileName: "x.xlsx", ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      statusCode: 400,
      message: "El archivo tiene un error: no se guardó nada. Corrígelos y vuelve a subirlo.",
      data: { errors: [{ row: 6, column: "Vencimiento", message: "la fecha ya pasó: un lote vencido no entra al inventario." }] },
    });
    expect(prismaMock.tbl_products.create).not.toHaveBeenCalled();
    expect(prismaMock.tbl_stock_entries.create).not.toHaveBeenCalled();
  });

  it("un producto existente inactivo es error", async () => {
    prismaMock.tbl_products.findMany.mockResolvedValue([{ prd_id: EXISTING, prd_name: "Gasas", prd_code: "GAS-01", prd_presentation: "10x10", prd_tracks_lots: true, sta_id: 2 }]);
    await expect(service.confirmImport({ file: await workbookFile([ROWS[3]]), ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      statusCode: 400,
      data: { errors: [{ row: 2, column: "Nombre", message: "Gasas está inactivo: actívalo antes de cargar su stock." }] },
    });
  });
});
