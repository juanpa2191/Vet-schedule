// Productos del inventario (ADR-0016): alta con lote interno, vacuna ligada, edición bajo bloqueo,
// estado y listado con stock y alertas calculados al leer.
import { jest } from "@jest/globals";
import { Prisma } from "@prisma/client";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../src/modules/inventory/products/products.service.js");

const CLINIC = testId(900);
const ADMIN = testId(1);
const PRODUCT = testId(80);
const RABIES = testId(60);
const ctx = { useId: ADMIN, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const product = (extra = {}) => ({
  prd_id: PRODUCT,
  cli_id: CLINIC,
  prd_name: "Amoxicilina",
  prd_type: "MEDICATION",
  prd_unit: "TABLET",
  prd_presentation: "500 mg",
  prd_brand: null,
  prd_code: null,
  prd_tracks_lots: true,
  prd_min_stock: new Prisma.Decimal("10"),
  prd_sale_price: null,
  vcn_id: null,
  sta_id: 1,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_inventory_expiry_days: 60 });
  prismaMock.tbl_products.findUnique.mockResolvedValue(null);
  prismaMock.tbl_products.findFirst.mockResolvedValue(null);
});

describe("products.service (ADR-0016)", () => {
  it("un producto de venta se crea sin lotes y con su lote interno, en la misma transacción", async () => {
    const result = await service.saveProduct({ name: "Collar", type: "RETAIL", unit: "UNIT", salePrice: "25000", ctx, idempotencyKey: KEY });
    const created = prismaMock.tbl_products.create.mock.calls[0][0].data;
    expect(created).toMatchObject({ cli_id: CLINIC, prd_name: "Collar", prd_tracks_lots: false, prd_sale_price: "25000.00", sta_id: 1, prd_create_by: ADMIN });
    expect(prismaMock.tbl_product_lots.create.mock.calls[0][0].data).toMatchObject({ prd_id: created.prd_id, plt_is_default: true });
    expect(result).toEqual({ message: "Producto creado.", prdId: created.prd_id });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0]).toMatchObject({ aud_entity: "PRODUCTO", aud_operation: "CREAR" });
  });

  it("un medicamento maneja lotes por defecto: no recibe lote interno", async () => {
    await service.saveProduct({ name: "Amoxicilina", type: "MEDICATION", unit: "TABLET", ctx, idempotencyKey: KEY });
    expect(prismaMock.tbl_products.create.mock.calls[0][0].data.prd_tracks_lots).toBe(true);
    expect(prismaMock.tbl_product_lots.create).not.toHaveBeenCalled();
  });

  it("solo un producto de tipo vacuna se liga a una vacuna activa de la clínica", async () => {
    await expect(service.saveProduct({ name: "X", type: "MEDICATION", unit: "UNIT", vaccineId: RABIES, ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      statusCode: 400,
      message: "Solo un producto de tipo vacuna se liga a una vacuna del catálogo.",
    });
    prismaMock.tbl_vaccines.findFirst.mockResolvedValueOnce(null);
    await expect(service.saveProduct({ name: "Nobivac", type: "VACCINE", unit: "DOSE", vaccineId: RABIES, ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      message: "La vacuna del catálogo no existe o está inactiva.",
    });
    expect(prismaMock.tbl_vaccines.findFirst.mock.calls[0][0].where).toEqual({ vcn_id: RABIES, cli_id: CLINIC, sta_id: 1 });
  });

  it("un código repetido en la clínica responde 409 con el producto que ya lo usa", async () => {
    prismaMock.tbl_products.findFirst.mockResolvedValueOnce({ prd_name: "Otro" });
    await expect(service.saveProduct({ name: "Y", type: "RETAIL", unit: "UNIT", code: "ABC", ctx, idempotencyKey: KEY })).rejects.toMatchObject({
      statusCode: 409,
      message: "Ya existe un producto con ese código: Otro.",
    });
  });

  it("editar bloquea el producto; si maneja lotes no cambia y la unidad no cambia con movimientos", async () => {
    prismaMock.tbl_products.findFirst.mockResolvedValueOnce(product());
    await expect(service.saveProduct({ prdId: PRODUCT, name: "Amoxicilina", type: "MEDICATION", unit: "TABLET", tracksLots: false, ctx })).rejects.toMatchObject({ statusCode: 400 });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_products/);

    prismaMock.tbl_products.findFirst.mockResolvedValueOnce(product());
    prismaMock.tbl_stock_movements.count.mockResolvedValueOnce(3);
    await expect(service.saveProduct({ prdId: PRODUCT, name: "Amoxicilina", type: "MEDICATION", unit: "CAPSULE", ctx })).rejects.toMatchObject({
      message: "La unidad no se cambia cuando el producto ya tiene movimientos.",
    });
  });

  it("el stock mínimo igual al guardado no cuenta como cambio (Decimal frente a texto)", async () => {
    prismaMock.tbl_products.findFirst.mockResolvedValueOnce(product());
    await expect(
      service.saveProduct({ prdId: PRODUCT, name: "Amoxicilina", type: "MEDICATION", unit: "TABLET", presentation: "500 mg", minStock: "10", ctx })
    ).resolves.toEqual({ message: "No había cambios." });
    expect(prismaMock.tbl_products.update).not.toHaveBeenCalled();
  });

  it("de otra clínica: 404", async () => {
    await expect(service.changeProductStatus({ prdId: PRODUCT, staId: 2, ctx })).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.tbl_products.findFirst.mock.calls[0][0].where).toEqual({ prd_id: PRODUCT, cli_id: CLINIC });
  });

  it("el listado trae el stock y las alertas, y filtra por alerta", async () => {
    prismaMock.tbl_products.findMany.mockResolvedValueOnce([
      { prd_id: PRODUCT, prd_min_stock: new Prisma.Decimal("10") },
      { prd_id: testId(81), prd_min_stock: null },
    ]);
    prismaMock.tbl_product_lots.findMany.mockResolvedValueOnce([
      { plt_id: testId(90), prd_id: PRODUCT, plt_number: "A", plt_expiry_date: new Date("2099-01-01T00:00:00Z"), plt_is_default: false },
      { plt_id: testId(91), prd_id: testId(81), plt_number: null, plt_expiry_date: null, plt_is_default: true },
    ]);
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValueOnce([
      { plt_id: testId(90), _sum: { smv_quantity: new Prisma.Decimal("4") } },
      { plt_id: testId(91), _sum: { smv_quantity: new Prisma.Decimal("12") } },
    ]);
    prismaMock.tbl_products.findMany.mockResolvedValueOnce([product()]);
    prismaMock.tbl_products.count.mockResolvedValueOnce(1);
    prismaMock.tbl_products.groupBy.mockResolvedValueOnce([{ sta_id: 1, _count: { _all: 2 } }]);

    const result = await service.paginationProducts({ alert: "LOW" }, ctx);
    expect(result.alertCounts).toEqual({ LOW: 1, EXPIRING: 0, EXPIRED: 0 });
    expect(prismaMock.tbl_products.findMany.mock.calls[1][0].where.AND[1]).toEqual({ prd_id: { in: [PRODUCT] } });
    expect(result.results[0]).toMatchObject({ prdId: PRODUCT, stock: "4.00", usableStock: "4.00", low: true, minStock: "10.00" });
  });
});
