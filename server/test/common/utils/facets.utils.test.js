import { jest } from "@jest/globals";
import { countBy, facetOptions, withoutFilters } from "../../../src/common/utils/facets.utils.js";

describe("facets.utils", () => {
  it("countBy agrupa por la columna y descarta los nulos", async () => {
    const model = { groupBy: jest.fn().mockResolvedValue([{ pty_id: 2, _count: { _all: 98 } }, { pty_id: null, _count: { _all: 1 } }]) };
    await expect(countBy(model, { a: 1 }, "pty_id")).resolves.toEqual(new Map([[2, 98]]));
    expect(model.groupBy).toHaveBeenCalledWith({ by: ["pty_id"], where: { a: 1 }, _count: { _all: true } });
  });

  it("withoutFilters quita solo las claves pedidas", () => {
    expect(withoutFilters({ ptyId: 2, catId: 1, name: "x" }, ["ptyId"])).toEqual({ catId: 1, name: "x" });
  });

  it("facetOptions ordena por nombre y conserva el elegido sin registros", () => {
    const options = facetOptions(new Map([[2, 98], [1, 140]]), (id) => ({ 1: "Insumo médico", 2: "Medicamento", 3: "Equipo médico" })[id], 3);
    expect(options).toEqual([
      { value: 3, label: "Equipo médico", count: 0 },
      { value: 1, label: "Insumo médico", count: 140 },
      { value: 2, label: "Medicamento", count: 98 },
    ]);
  });

  it("facetOptions funciona con ids UUID como valores (ADR-0014)", () => {
    const dog = "01900000-0000-7000-8000-000000000001";
    const cat = "01900000-0000-7000-8000-000000000002";
    const names = new Map([[dog, "Canino"], [cat, "Felino"]]);
    expect(facetOptions(new Map([[dog, 4]]), (id) => names.get(id), cat)).toEqual([
      { value: dog, label: "Canino", count: 4 },
      { value: cat, label: "Felino", count: 0 },
    ]);
  });
});
