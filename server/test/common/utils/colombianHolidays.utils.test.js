import { colombianHolidayOn, colombianHolidays, easterSunday, isColombianHoliday } from "../../../src/common/utils/colombianHolidays.utils.js";

describe("festivos de Colombia (ADR-0019, decisión 3)", () => {
  it("calcula el domingo de Pascua", () => {
    expect(easterSunday(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
    expect(easterSunday(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    expect(easterSunday(2025).toISOString().slice(0, 10)).toBe("2025-04-20");
  });

  it("2026: los 18 festivos, con los trasladados al lunes y los de la Pascua", () => {
    expect(colombianHolidays(2026).map((holiday) => holiday.date)).toEqual([
      "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18", "2026-06-08", "2026-06-15",
      "2026-06-29", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12", "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25",
    ]);
  });

  it("2027: Reyes y San José al lunes; Semana Santa en marzo", () => {
    expect(colombianHolidays(2027).map((holiday) => holiday.date)).toEqual([
      "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-10", "2027-05-31", "2027-06-07",
      "2027-07-05", "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01", "2027-11-15", "2027-12-08", "2027-12-25",
    ]);
  });

  it("dice qué festivo cae en una fecha", () => {
    expect(colombianHolidayOn("2026-12-25")).toEqual({ date: "2026-12-25", name: "Navidad" });
    expect(colombianHolidayOn("2026-01-12")?.name).toBe("Reyes Magos");
    expect(isColombianHoliday("2026-01-06")).toBe(false);
    expect(isColombianHoliday("2026-12-24")).toBe(false);
    expect(colombianHolidayOn("no es fecha")).toBeNull();
  });
});
