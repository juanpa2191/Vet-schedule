// Lectura y validación de las filas de la carga desde Excel (fase 11, bloque C), sin BD.
import { errorText, parseImportDate, parseImportNumber, validateImportRows } from "../../../src/modules/inventory/stockMovements/inventoryImportTerms.js";

const TODAY = "2026-12-25";
const VACCINES = new Map([["nobivac rabia", "vcn-1"]]);
// Código, Nombre, Presentación, Tipo, Unidad, Stock mínimo, Precio, IVA, Vacuna, Lote, Vencimiento, Cantidad, Costo
const cells = (overrides = {}) => {
  const base = { code: "", name: "Amoxicilina", presentation: "500 mg", type: "Medicamento", unit: "Tableta", minStock: "", salePrice: "", vat: "", vaccine: "", lot: "A1", expiry: "31/12/2027", quantity: "10", cost: "" };
  const v = { ...base, ...overrides };
  return [v.code, v.name, v.presentation, v.type, v.unit, v.minStock, v.salePrice, v.vat, v.vaccine, v.lot, v.expiry, v.quantity, v.cost];
};
const run = (rows) => validateImportRows(rows.map((c, index) => ({ row: index + 2, cells: c })), { today: TODAY, expiryDays: 60, vaccines: VACCINES });

describe("parseImportDate y parseImportNumber", () => {
  it("entiende fechas de Excel, números de serie, dd/mm/aaaa y aaaa-mm-dd", () => {
    expect(parseImportDate(new Date(Date.UTC(2027, 4, 31)))).toBe("2027-05-31");
    expect(parseImportDate(46538)).toBe("2027-05-31");
    expect(parseImportDate("31/05/2027")).toBe("2027-05-31");
    expect(parseImportDate("1/5/2027")).toBe("2027-05-01");
    expect(parseImportDate("2027-05-31")).toBe("2027-05-31");
    expect(parseImportDate({ formula: "TODAY()", result: new Date(Date.UTC(2027, 0, 2)) })).toBe("2027-01-02");
    expect(parseImportDate("31/02/2027")).toBeNull();
    expect(parseImportDate("mañana")).toBeNull();
  });

  it("acepta coma decimal y separador de miles con punto", () => {
    expect(parseImportNumber("2,5")).toBe("2.5");
    expect(parseImportNumber("1.200,50")).toBe("1200.50");
    expect(parseImportNumber(12.345)).toBe("12.35");
    expect(parseImportNumber("$ 3.500,00")).toBe("3500.00");
    expect(parseImportNumber("12.000")).toBe("12000");
    expect(parseImportNumber("2.75")).toBe("2.75");
    expect(parseImportNumber("")).toBeNull();
  });
});

describe("validateImportRows", () => {
  it("una fila correcta: producto, lote, vencimiento y cantidad en texto canónico, IVA 19 % por defecto", () => {
    const { items, errors } = run([cells({ quantity: "2,5", cost: "1.500", salePrice: "3500" })]);
    expect(errors).toEqual([]);
    expect(items[0]).toMatchObject({
      row: 2,
      lotNumber: "A1",
      expiryDate: "2027-12-31",
      quantity: "2.50",
      unitCost: "1500.00",
      product: { name: "Amoxicilina", presentation: "500 mg", type: "MEDICATION", unit: "TABLET", vat: "IVA_19", salePrice: "3500.00" },
    });
  });

  it("señala cada error con su fila y columna y no deja pasar la fila", () => {
    const { items, errors } = run([cells({ name: "", type: "Jarabe", unit: "Litro", expiry: "01/01/2020", quantity: "0", vat: "16" })]);
    expect(items).toEqual([]);
    expect(errors.map(errorText)).toEqual(
      expect.arrayContaining([
        "Fila 2, Nombre: es obligatorio.",
        'Fila 2, Tipo: "Jarabe" no es un tipo. Usa Medicamento, Vacuna, Insumo o Venta.',
        'Fila 2, Unidad: "Litro" no es una unidad de la lista.',
        'Fila 2, IVA: "16" no es un IVA. Usa 19 %, 5 %, Exento o Excluido.',
        "Fila 2, Vencimiento: la fecha ya pasó: un lote vencido no entra al inventario.",
        "Fila 2, Cantidad: debe ser un número mayor que cero, con hasta 2 decimales.",
      ])
    );
  });

  it("el mismo producto y lote dos veces, u otro tipo para el mismo producto, es error", () => {
    const { errors } = run([cells(), cells(), cells({ lot: "B2", unit: "Cápsula" })]);
    expect(errors.map(errorText)).toEqual([
      "Fila 3, Lote: el mismo producto y lote ya está en la fila 2.",
      "Fila 4, Tipo: el mismo producto aparece en la fila 2 con otro tipo o unidad.",
    ]);
  });

  it("la vacuna del catálogo solo en tipo Vacuna y si existe en la clínica; avisa lo que vence pronto", () => {
    const ok = run([cells({ name: "Rabia", type: "Vacuna", unit: "Dosis", vaccine: "Nobivac  RABIA", expiry: "2027-01-20" })]);
    expect(ok.errors).toEqual([]);
    expect(ok.items[0].product.vaccineId).toBe("vcn-1");
    expect(ok.warnings.map(errorText)).toEqual(["Fila 2, Vencimiento: vence pronto (2027-01-20)."]);
    const bad = run([cells({ vaccine: "Nobivac Rabia" }), cells({ name: "Otra", type: "Vacuna", vaccine: "Inexistente" })]);
    expect(bad.errors.map(errorText)).toEqual([
      "Fila 2, Vacuna del catálogo: solo un producto de tipo Vacuna se liga a una vacuna del catálogo.",
      'Fila 3, Vacuna del catálogo: "Inexistente" no está en el catálogo de vacunas de la clínica.',
    ]);
  });
});
