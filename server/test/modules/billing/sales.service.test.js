// Ventas (ADR-0017): el borrador toma precio e IVA del catálogo y cambiar el precio pide permiso; cobrar
// exige turno abierto, bloquea TURNO_CAJA → VENTA → PRODUCTO → RESOLUCION_FACTURACION, recalcula,
// descuenta el inventario por lote (FEFO), toma el número y registra los pagos.
import { jest } from "@jest/globals";
import { Prisma } from "@prisma/client";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../src/modules/billing/sales/sales.service.js");

const CLINIC = testId(900);
const CASHIER = testId(1);
const SALE = testId(10);
const SESSION = testId(20);
const RESOLUTION = testId(30);
const SERVICE = testId(40);
const PRODUCT = testId(50);
const LOT_OLD = testId(60);
const LOT_NEW = testId(61);
const LINE_SVC = testId(70);
const LINE_PRD = testId(71);
const ctx = { useId: CASHIER, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const D = (value) => new Prisma.Decimal(value);

const serviceLine = { sln_id: LINE_SVC, sln_order: 1, sln_kind: "SERVICE", svc_id: SERVICE, prd_id: null, plt_id: null, clr_id: null, sln_description: "Consulta", sln_quantity: D("1"), sln_unit_price: D("50000"), sln_discount: D("0"), sln_vat: "EXCLUDED" };
const productLine = { sln_id: LINE_PRD, sln_order: 2, sln_kind: "PRODUCT", svc_id: null, prd_id: PRODUCT, plt_id: null, clr_id: null, sln_description: "Concentrado", sln_quantity: D("2"), sln_unit_price: D("11900"), sln_discount: D("0"), sln_vat: "IVA_19" };

const setup = ({ lines = [serviceLine], vatResponsible = true, session = true } = {}) => {
  prismaMock.tbl_billing_settings.findFirst.mockResolvedValue({ bst_id: testId(5), cli_id: CLINIC, bst_mode: "INTERNAL", bst_vat_responsible: vatResponsible, bst_provider: null });
  prismaMock.tbl_cash_sessions.findFirst.mockResolvedValue(session ? { csh_id: SESSION, cli_id: CLINIC, use_id: CASHIER, csh_state: "OPEN" } : null);
  prismaMock.tbl_invoice_resolutions.findFirst.mockResolvedValue({ irs_id: RESOLUTION, cli_id: CLINIC, irs_doc_type: "RECEIPT", irs_prefix: "RC", irs_from: 1, irs_to: 999999999, irs_active: true, irs_valid_from: null, irs_valid_to: null });
  prismaMock.tbl_sales.findFirst.mockImplementation(async (args) =>
    args.include ? { sal_id: SALE, cli_id: CLINIC, sal_state: "OPEN", sal_buyer_type: "FINAL_CONSUMER", tbl_sale_lines: lines, tbl_owners: null } : { sal_state: "OPEN" }
  );
  prismaMock.tbl_sale_lines.findMany.mockResolvedValue(lines.filter((l) => l.sln_kind === "PRODUCT").map((l) => ({ prd_id: l.prd_id })));
  prismaMock.tbl_sale_lines.findFirst.mockResolvedValue(null);
  prismaMock.tbl_sales.aggregate.mockResolvedValue({ _max: { sal_doc_number: 41 } });
  prismaMock.tbl_vaccinations.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_products.findFirst.mockResolvedValue({ prd_id: PRODUCT, cli_id: CLINIC, prd_name: "Concentrado", sta_id: 1 });
  prismaMock.tbl_product_lots.findMany.mockResolvedValue([
    { plt_id: LOT_NEW, prd_id: PRODUCT, plt_number: "B", plt_expiry_date: new Date("2099-06-01T00:00:00Z"), plt_is_default: false },
    { plt_id: LOT_OLD, prd_id: PRODUCT, plt_number: "A", plt_expiry_date: new Date("2098-01-01T00:00:00Z"), plt_is_default: false },
  ]);
  prismaMock.tbl_product_lots.findFirst.mockImplementation(async ({ where }) => ({ plt_id: where.plt_id, prd_id: PRODUCT, plt_number: "A", plt_expiry_date: new Date("2098-01-01T00:00:00Z") }));
  prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([
    { plt_id: LOT_OLD, _sum: { smv_quantity: D("5") } },
    { plt_id: LOT_NEW, _sum: { smv_quantity: D("5") } },
  ]);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_sales.findUnique.mockResolvedValue(null);
});

describe("borrador", () => {
  beforeEach(() => {
    setup();
    prismaMock.tbl_services.findMany.mockResolvedValue([{ svc_id: SERVICE, cli_id: CLINIC, svc_name: "Consulta", svc_price: D("50000"), svc_vat: "EXCLUDED", sta_id: 1 }]);
  });

  it("toma la descripción, el precio y el IVA del servicio", async () => {
    await expect(service.saveSale({ sale: { buyerType: "FINAL_CONSUMER" }, lines: [{ kind: "SERVICE", svcId: SERVICE, quantity: "1" }], canDiscount: false, ctx, idempotencyKey: KEY })).resolves.toMatchObject({ message: "Venta guardada." });
    expect(prismaMock.tbl_sale_lines.createMany.mock.calls[0][0].data[0]).toMatchObject({ cli_id: CLINIC, sln_description: "Consulta", sln_unit_price: "50000.00", sln_total: "50000.00", sln_moves_stock: false });
    expect(prismaMock.tbl_sales.create.mock.calls[0][0].data).toMatchObject({ cli_id: CLINIC, sal_total: "50000.00", sal_idempotency_key: KEY });
  });

  it("cambiar el precio o descontar sin permiso responde 403 y no escribe", async () => {
    await expect(
      service.saveSale({ sale: { buyerType: "FINAL_CONSUMER" }, lines: [{ kind: "SERVICE", svcId: SERVICE, quantity: "1", unitPrice: "40000" }], canDiscount: false, ctx, idempotencyKey: KEY })
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      service.saveSale({ sale: { buyerType: "FINAL_CONSUMER" }, lines: [{ kind: "SERVICE", svcId: SERVICE, quantity: "1", discount: "1" }], canDiscount: false, ctx, idempotencyKey: KEY })
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(prismaMock.tbl_sales.create).not.toHaveBeenCalled();
  });

  it("un consumidor final no lleva propietario", async () => {
    await expect(service.saveSale({ sale: { buyerType: "FINAL_CONSUMER", ownId: testId(3) }, lines: [{ kind: "SERVICE", svcId: SERVICE, quantity: "1" }], canDiscount: true, ctx })).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("cobrar", () => {
  it("sin turno abierto responde 409 y no bloquea", async () => {
    setup({ session: false });
    await expect(service.confirmSale({ salId: SALE, payments: [{ method: "CASH", amount: "50000" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 409, message: "Abre tu turno de caja antes de cobrar." });
    expect(prismaMock.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it("bloquea en orden, numera con el siguiente del rango y registra pagos y cambio", async () => {
    setup();
    await expect(service.confirmSale({ salId: SALE, payments: [{ method: "CASH", amount: "60000" }], ctx, idempotencyKey: KEY })).resolves.toMatchObject({ number: "RC-42", change: "10000.00", edcId: null });
    const locked = prismaMock.$queryRawUnsafe.mock.calls.map(([sql]) => sql.match(/FROM (\w+)/)[1]);
    expect(locked).toEqual(["tbl_cash_sessions", "tbl_sales", "tbl_invoice_resolutions"]);
    expect(prismaMock.tbl_sales.update.mock.calls[0][0].data).toMatchObject({ sal_state: "PAID", sal_doc_type: "RECEIPT", sal_doc_prefix: "RC", sal_doc_number: 42, sal_total: "50000.00", sal_change: "10000.00", csh_id: SESSION, sal_paid_by: CASHIER, sal_confirm_idempotency_key: KEY });
    expect(prismaMock.tbl_sale_payments.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ sal_id: SALE, csh_id: SESSION, spy_method: "CASH", spy_amount: "60000.00" })]);
  });

  it("descuenta el producto del lote que vence primero y lo recalcula con el IVA vigente", async () => {
    setup({ lines: [serviceLine, productLine] });
    await service.confirmSale({ salId: SALE, payments: [{ method: "DEBIT_CARD", amount: "73800" }], ctx, idempotencyKey: KEY });
    const locked = prismaMock.$queryRawUnsafe.mock.calls.map(([sql]) => sql.match(/FROM (\w+)/)[1]);
    expect(locked).toEqual(["tbl_cash_sessions", "tbl_sales", "tbl_products", "tbl_invoice_resolutions"]);
    const productUpdate = prismaMock.tbl_sale_lines.update.mock.calls.find(([args]) => args.where.sln_id === LINE_PRD)[0].data;
    expect(productUpdate).toMatchObject({ plt_id: LOT_OLD, sln_moves_stock: true, sln_base: "20000.00", sln_vat_amount: "3800.00", sln_total: "23800.00" });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ prd_id: PRODUCT, plt_id: LOT_OLD, smv_type: "SALE", smv_quantity: "-2.00", sal_id: SALE });
  });

  it("los pagos que no cubren el total responden 400 sin numerar", async () => {
    setup();
    await expect(service.confirmSale({ salId: SALE, payments: [{ method: "CASH", amount: "100" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 400 });
    expect(prismaMock.tbl_sales.update).not.toHaveBeenCalled();
  });

  it("una atención ya cobrada en otra venta responde 409", async () => {
    setup({ lines: [{ ...serviceLine, clr_id: testId(80) }] });
    prismaMock.tbl_sale_lines.findFirst.mockResolvedValue({ sln_id: testId(81) });
    await expect(service.confirmSale({ salId: SALE, payments: [{ method: "CASH", amount: "50000" }], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 409, message: "Esta atención ya se cobró en otra venta." });
  });
});
