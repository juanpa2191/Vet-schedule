// Movimientos del inventario (ADR-0016): el stock se valida bajo el bloqueo del producto y nunca queda
// negativo; un lote vencido solo sale por baja; las entradas reutilizan o crean lotes y se anulan solo
// si ningún lote queda negativo; la vacunación descuenta y devuelve.
import { jest } from "@jest/globals";
import { Prisma } from "@prisma/client";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../src/modules/inventory/stockMovements/stockMovements.service.js");

const CLINIC = testId(900);
const ADMIN = testId(1);
const PRODUCT = testId(80);
const LOT = testId(90);
const ENTRY = testId(95);
const RECORD = testId(70);
const ctx = { useId: ADMIN, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const D = (value) => new Prisma.Decimal(value);
const product = (extra = {}) => ({ prd_id: PRODUCT, cli_id: CLINIC, prd_name: "Amoxicilina", prd_tracks_lots: true, sta_id: 1, ...extra });
const lot = (extra = {}) => ({ plt_id: LOT, prd_id: PRODUCT, plt_number: "A1", plt_expiry_date: new Date("2099-01-01T00:00:00Z"), plt_is_default: false, ...extra });
const stock = (value) => prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: LOT, _sum: { smv_quantity: D(value) } }]);

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_products.findFirst.mockResolvedValue(product());
  prismaMock.tbl_product_lots.findFirst.mockResolvedValue(lot());
  prismaMock.tbl_stock_movements.findUnique.mockResolvedValue(null);
  prismaMock.tbl_stock_entries.findUnique.mockResolvedValue(null);
  stock("5");
});

describe("salidas, ajustes y bajas", () => {
  it("una salida bloquea el producto como primera sentencia y registra la cantidad en negativo", async () => {
    await expect(service.createExit({ prdId: PRODUCT, pltId: LOT, type: "DISPENSE", quantity: "2.5", ctx, idempotencyKey: KEY })).resolves.toEqual({ message: "Movimiento registrado." });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_products .* FOR UPDATE/);
    expect(prismaMock.tbl_stock_movements.groupBy.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, plt_id: LOT });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ cli_id: CLINIC, prd_id: PRODUCT, plt_id: LOT, smv_type: "DISPENSE", smv_quantity: "-2.50", smv_idempotency_key: KEY });
  });

  it("si el lote no alcanza responde 409 con lo disponible y no escribe (DOM-15)", async () => {
    stock("1");
    await expect(service.createExit({ prdId: PRODUCT, pltId: LOT, type: "INTERNAL_USE", quantity: "2", ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      statusCode: 409,
      message: "El lote A1 tiene 1.00 disponibles.",
    });
    expect(prismaMock.tbl_stock_movements.create).not.toHaveBeenCalled();
  });

  it("un lote vencido solo sale por baja", async () => {
    prismaMock.tbl_product_lots.findFirst.mockResolvedValue(lot({ plt_expiry_date: new Date("2020-01-01T00:00:00Z") }));
    await expect(service.createExit({ prdId: PRODUCT, pltId: LOT, type: "PATIENT_USE", quantity: "1", ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.createAdjustment({ prdId: PRODUCT, pltId: LOT, type: "WRITE_OFF", quantity: "1", reason: "Vencido", ctx, idempotencyKey: KEY })).resolves.toBeTruthy();
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "WRITE_OFF", smv_quantity: "-1.00", smv_reason: "Vencido" });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0]).toMatchObject({ aud_entity: "MOVIMIENTO_INVENTARIO" });
  });

  it("un ajuste de entrada suma sin mirar el stock; un tipo que no corresponde al endpoint se rechaza", async () => {
    await service.createAdjustment({ prdId: PRODUCT, pltId: LOT, type: "ADJUST_IN", quantity: "3", reason: "Conteo físico", ctx, idempotencyKey: KEY });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "ADJUST_IN", smv_quantity: "3.00" });
    expect(prismaMock.tbl_stock_movements.groupBy).not.toHaveBeenCalled();
    expect(() => service.createExit({ prdId: PRODUCT, pltId: LOT, type: "ADJUST_IN", quantity: "1", ctx })).toThrow("Tipo de salida inválido.");
    expect(() => service.createAdjustment({ prdId: PRODUCT, pltId: LOT, type: "DISPENSE", quantity: "1", ctx })).toThrow("Tipo de ajuste inválido.");
  });

  it("un producto de otra clínica responde 404", async () => {
    prismaMock.tbl_products.findFirst.mockResolvedValue(null);
    await expect(service.createExit({ prdId: PRODUCT, pltId: LOT, type: "DISPENSE", quantity: "1", ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.tbl_products.findFirst.mock.calls[0][0].where).toEqual({ prd_id: PRODUCT, cli_id: CLINIC });
  });
});

describe("entradas de compra", () => {
  const entry = { date: "2026-12-01", supplier: "Distribuidora", invoiceNumber: "F-1" };

  it("crea un lote nuevo o reutiliza el que tiene el mismo número y vencimiento", async () => {
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(lot({ plt_number: "B2" }));
    prismaMock.tbl_products.findFirst.mockResolvedValue(product());
    const lines = [
      { prdId: PRODUCT, lotNumber: "N1", expiryDate: "2099-06-01", quantity: "3", unitCost: "1800" },
      { prdId: PRODUCT, lotNumber: "B2", expiryDate: "2099-01-01", quantity: "1", unitCost: null },
    ];
    const result = await service.createEntry({ entry, lines, ctx, idempotencyKey: KEY });
    expect(prismaMock.tbl_product_lots.create).toHaveBeenCalledTimes(1);
    const movements = prismaMock.tbl_stock_movements.create.mock.calls.map((call) => call[0].data);
    expect(movements.map((m) => [m.smv_type, m.smv_quantity, m.smv_unit_cost, m.sen_id])).toEqual([
      ["ENTRY", "3.00", "1800.00", result.senId],
      ["ENTRY", "1.00", null, result.senId],
    ]);
  });

  it("un producto con lotes exige lote y vencimiento; uno vencido se rechaza; uno sin lotes no los admite", async () => {
    await expect(service.createEntry({ entry, lines: [{ prdId: PRODUCT, quantity: "1" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.createEntry({ entry, lines: [{ prdId: PRODUCT, lotNumber: "V", expiryDate: "2020-01-01", quantity: "1" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      message: "El lote V de Amoxicilina ya está vencido.",
    });
    prismaMock.tbl_products.findFirst.mockResolvedValue(product({ prd_tracks_lots: false, prd_name: "Collar" }));
    await expect(service.createEntry({ entry, lines: [{ prdId: PRODUCT, lotNumber: "X", quantity: "1" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      message: "Collar no maneja lotes: deja vacíos el lote y el vencimiento.",
    });
  });

  it("un producto inactivo no recibe entradas y la fecha no puede ser futura", async () => {
    prismaMock.tbl_products.findFirst.mockResolvedValue(product({ sta_id: 2 }));
    await expect(service.createEntry({ entry, lines: [{ prdId: PRODUCT, lotNumber: "A", expiryDate: "2099-01-01", quantity: "1" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.createEntry({ entry: { ...entry, date: "2999-01-01" }, lines: [{ prdId: PRODUCT, quantity: "1" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      message: "La fecha de la entrada no puede ser futura.",
    });
  });

  it("anular bloquea productos y entrada; si un lote quedaría negativo responde 409; si no, escribe los reversos", async () => {
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([
      { prd_id: PRODUCT, plt_id: LOT, smv_quantity: D("4"), tbl_product_lots: lot(), tbl_products: { prd_name: "Amoxicilina" } },
    ]);
    prismaMock.tbl_stock_entries.findFirst.mockResolvedValue({ sen_id: ENTRY, cli_id: CLINIC, sen_state: "ACTIVE" });
    stock("3");
    await expect(service.voidEntry({ senId: ENTRY, reason: "Factura errada", ctx })).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0])).toEqual([expect.stringMatching(/tbl_products/), expect.stringMatching(/tbl_stock_entries/)]);

    stock("4");
    await expect(service.voidEntry({ senId: ENTRY, reason: "Factura errada", ctx })).resolves.toEqual({ message: "Entrada anulada." });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "ENTRY_VOID", smv_quantity: "-4.00", sen_id: ENTRY, smv_reason: "Factura errada" });
    expect(prismaMock.tbl_stock_entries.update.mock.calls[0][0].data).toMatchObject({ sen_state: "VOIDED", sen_voided_by: ADMIN, sen_void_reason: "Factura errada" });
  });

  it("una entrada ya anulada responde 409", async () => {
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([]);
    prismaMock.tbl_stock_entries.findFirst.mockResolvedValue({ sen_id: ENTRY, cli_id: CLINIC, sen_state: "VOIDED" });
    await expect(service.voidEntry({ senId: ENTRY, reason: "Otra vez", ctx })).rejects.toMatchObject({ statusCode: 409, message: "La entrada ya está anulada." });
  });
});

describe("vacunación (ADR-0016, decisión 8)", () => {
  it("descuenta una unidad con el registro clínico; sin existencias, 409", async () => {
    await service.registerVaccinationExit(prismaMock, { prdId: PRODUCT, pltId: LOT, clrId: RECORD }, ctx);
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "VACCINATION", smv_quantity: "-1.00", clr_id: RECORD });
    stock("0");
    await expect(service.registerVaccinationExit(prismaMock, { prdId: PRODUCT, pltId: LOT, clrId: RECORD }, ctx)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("el reverso devuelve solo lo que quedó descontado en cada lote", async () => {
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([
      { prd_id: PRODUCT, plt_id: LOT, smv_quantity: D("-1") },
      { prd_id: PRODUCT, plt_id: LOT, smv_quantity: D("1") },
      { prd_id: PRODUCT, plt_id: testId(91), smv_quantity: D("-1") },
    ]);
    await service.reverseVaccinationExits(prismaMock, { clrId: RECORD, reason: "Lote equivocado" }, ctx);
    const created = prismaMock.tbl_stock_movements.create.mock.calls.map((call) => call[0].data);
    expect(created).toEqual([expect.objectContaining({ plt_id: testId(91), smv_type: "VACCINATION_VOID", smv_quantity: "1.00", clr_id: RECORD, smv_reason: "Lote equivocado" })]);
  });
});
