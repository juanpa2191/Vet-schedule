import { zonedParts, zonedToUtc } from "../../../src/common/utils/date.utils.js";

describe("hora local de una zona (ADR-0019)", () => {
  it("un instante UTC visto en Bogotá (UTC−5)", () => {
    expect(zonedParts(new Date("2026-12-28T13:30:00Z"), "America/Bogota")).toEqual({ date: "2026-12-28", minutes: 8 * 60 + 30, weekday: 1 });
    // 2:00 UTC del lunes es todavía domingo en Bogotá.
    expect(zonedParts(new Date("2026-12-28T02:00:00Z"), "America/Bogota")).toEqual({ date: "2026-12-27", minutes: 21 * 60, weekday: 7 });
  });

  it("fecha y minutos locales a UTC, también en una zona con cambio de hora", () => {
    expect(zonedToUtc("2026-12-28", 8 * 60, "America/Bogota").toISOString()).toBe("2026-12-28T13:00:00.000Z");
    expect(zonedToUtc("2026-07-01", 9 * 60, "Europe/Madrid").toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(zonedToUtc("2026-01-15", 9 * 60, "Europe/Madrid").toISOString()).toBe("2026-01-15T08:00:00.000Z");
  });
});
