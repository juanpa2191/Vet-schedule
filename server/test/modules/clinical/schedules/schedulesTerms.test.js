import {
  freeSlots,
  hoursProblem,
  intersectRanges,
  openRanges,
  rangesForDay,
  rangesLabel,
  scheduleProblem,
  subtractRange,
} from "../../../../src/modules/clinical/schedules/schedulesTerms.js";

const r = (start, end) => ({ start: start * 60, end: end * 60 });
const baseDay = (extra = {}) => ({ weekday: 1, holiday: null, clinicRanges: [r(8, 12), r(14, 18)], vetRanges: null, closures: [], absences: [], ...extra });

describe("horario semanal (ADR-0019)", () => {
  it("valida días, horas en pasos de 5 minutos, apertura antes del cierre, tramos por día y cruces", () => {
    expect(hoursProblem([{ weekday: 1, open: "08:00", close: "12:00" }, { weekday: 1, open: "14:00", close: "18:00" }])).toBeNull();
    expect(hoursProblem([{ weekday: 9, open: "08:00", close: "12:00" }])).toBe("El día del horario no es válido.");
    expect(hoursProblem([{ weekday: 1, open: "08:03", close: "12:00" }])).toMatch(/pasos de 5 minutos/);
    expect(hoursProblem([{ weekday: 6, open: "12:00", close: "08:00" }])).toBe("En los sábados, la apertura debe ser antes del cierre.");
    expect(hoursProblem([{ weekday: 2, open: "08:00", close: "12:00" }, { weekday: 2, open: "11:00", close: "13:00" }])).toBe("En los martes hay tramos que se cruzan.");
    const five = [7, 9, 11, 13, 15].map((h) => ({ weekday: 8, open: `${String(h).padStart(2, "0")}:00`, close: `${String(h).padStart(2, "0")}:30` }));
    expect(hoursProblem(five)).toBe("Cada día admite hasta 4 tramos.");
  });

  it("tramos de un día, intersección, cortes y texto", () => {
    const hours = [{ weekday: 1, open: "14:00", close: "18:00" }, { weekday: 1, open: "08:00", close: "12:00" }, { weekday: 2, open: "08:00", close: "18:00" }];
    expect(rangesForDay(hours, 1)).toEqual([r(8, 12), r(14, 18)]);
    expect(intersectRanges([r(8, 18)], [r(10, 12), r(16, 20)])).toEqual([r(10, 12), r(16, 18)]);
    expect(subtractRange([r(8, 18)], r(12, 14))).toEqual([r(8, 12), r(14, 18)]);
    expect(rangesLabel([r(8, 12), r(14, 18)])).toBe("de 8:00 a 12:00 y de 14:00 a 18:00");
  });
});

describe("si una cita cabe (DOM-29)", () => {
  const check = (startH, endH, day, date = "2026-12-28") => scheduleProblem({ date, startMin: startH * 60, endMin: endH * 60, day, vetName: "Vera Vet" });

  it("cabe dentro de un tramo y no entre tramos", () => {
    expect(check(9, 9.5, baseDay())).toBeNull();
    expect(check(11.5, 12.5, baseDay())).toBe("La clínica atiende el 28 dic 2026 de 8:00 a 12:00 y de 14:00 a 18:00.");
  });

  it("festivo sin tramos del día 8: el mensaje nombra el festivo", () => {
    const day = baseDay({ holiday: { name: "Navidad" }, clinicRanges: [] });
    expect(check(9, 10, day, "2026-12-25")).toBe("El 25 dic 2026 es festivo (Navidad) y la clínica no atiende.");
  });

  it("día sin atención, cierre de día completo y cierre de un tramo", () => {
    expect(check(9, 10, baseDay({ weekday: 7, clinicRanges: [] }))).toBe("La clínica no atiende los domingos.");
    expect(check(9, 10, baseDay({ closures: [{ start: 0, end: 1440, reason: "Inventario", fullDay: true }] }))).toBe("La clínica cierra el 28 dic 2026: Inventario.");
    expect(check(15, 16, baseDay({ closures: [{ ...r(14, 16), reason: "Capacitación", fullDay: false }] }))).toBe("La clínica cierra de 14:00 a 16:00 ese día: Capacitación.");
  });

  it("horario propio del veterinario y su ausencia", () => {
    expect(check(9, 10, baseDay({ vetRanges: [r(14, 18)] }))).toBe("Vera Vet atiende el 28 dic 2026 de 14:00 a 18:00.");
    expect(check(9, 10, baseDay({ vetRanges: [] }))).toBe("Vera Vet no atiende los lunes.");
    expect(check(9, 10, baseDay({ absences: [{ start: 0, end: 1440, untilLabel: "3 ene 2027 a las 18:00" }] }))).toBe("Vera Vet está ausente hasta el 3 ene 2027 a las 18:00.");
  });
});

describe("horas libres", () => {
  it("pasos de 15 minutos dentro de lo abierto, sin cruzar citas, desde ahora", () => {
    const open = openRanges({ clinicRanges: [r(8, 10)], closures: [{ ...r(9, 9.5) }] });
    expect(open).toEqual([r(8, 9), r(9.5, 10)]);
    expect(freeSlots({ open, busy: [r(8, 8.5)], minutes: 30 }).map((m) => m / 60)).toEqual([8.5, 9.5]);
    expect(freeSlots({ open: [r(8, 10)], minutes: 30, fromMin: 8 * 60 + 50 }).map((m) => m / 60)).toEqual([9, 9.25, 9.5]);
  });
});
