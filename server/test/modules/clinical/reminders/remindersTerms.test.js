// Reglas puras de los recordatorios (ADR-0018): configuración, ventana, canal según el consentimiento y textos.
import {
  appointmentScheduleAt,
  appointmentStillUseful,
  buildMessage,
  clockLabel,
  isWithinWindow,
  longDate,
  pickChannel,
  settingsProblem,
} from "../../../../src/modules/clinical/reminders/remindersTerms.js";

const SETTINGS = { enabled: true, emailEnabled: true, whatsappEnabled: true, preferredChannel: "WHATSAPP", appointmentHours: 24, vaccineDays: 7, windowStart: "08:00", windowEnd: "20:00" };
const OWNER = { email: "ana@correo.test", mobile: "+573001112233" };

describe("settingsProblem", () => {
  it("acepta la configuración por defecto y rechaza horas, días y ventana fuera de rango", () => {
    expect(settingsProblem(SETTINGS)).toBeNull();
    expect(settingsProblem({ ...SETTINGS, appointmentHours: 1 })).toBe("El aviso de la cita sale de 2 a 72 horas antes.");
    expect(settingsProblem({ ...SETTINGS, vaccineDays: 31 })).toBe("El aviso de la vacuna sale de 1 a 30 días antes.");
    expect(settingsProblem({ ...SETTINGS, windowStart: "05:00" })).toMatch(/entre las 6:00 y las 22:00/);
    expect(settingsProblem({ ...SETTINGS, windowStart: "20:00", windowEnd: "08:00" })).toMatch(/empieza antes de terminar/);
  });

  it("el canal preferido va entre los activos y para activar hace falta un canal", () => {
    expect(settingsProblem({ ...SETTINGS, whatsappEnabled: false })).toBe("El canal preferido debe estar entre los activos.");
    expect(settingsProblem({ ...SETTINGS, emailEnabled: false, whatsappEnabled: false, preferredChannel: null })).toBe("Activa al menos un canal antes de encender los recordatorios.");
    expect(settingsProblem({ ...SETTINGS, enabled: false, emailEnabled: false, whatsappEnabled: false, preferredChannel: null })).toBeNull();
  });
});

describe("pickChannel (DOM-27)", () => {
  it("usa el preferido si el propietario lo autorizó; si no, el otro activo y autorizado", () => {
    expect(pickChannel({ settings: SETTINGS, consent: { email: true, whatsapp: true }, owner: OWNER })).toEqual({ channel: "WHATSAPP", destination: OWNER.mobile });
    expect(pickChannel({ settings: SETTINGS, consent: { email: true, whatsapp: false }, owner: OWNER })).toEqual({ channel: "EMAIL", destination: OWNER.email });
  });

  it("nunca envía por un canal no autorizado, revocado o que la clínica no usa", () => {
    expect(pickChannel({ settings: SETTINGS, consent: null, owner: OWNER }).reason).toBe("El propietario no tiene autorización de datos vigente.");
    expect(pickChannel({ settings: SETTINGS, consent: { email: true, whatsapp: true, revokedAt: new Date() }, owner: OWNER }).reason).toBe("El propietario revocó la autorización de datos.");
    expect(pickChannel({ settings: { ...SETTINGS, whatsappEnabled: false, preferredChannel: "EMAIL" }, consent: { email: false, whatsapp: true }, owner: OWNER }).reason).toBe(
      "El propietario no autorizó ningún canal que la clínica usa."
    );
    expect(pickChannel({ settings: { ...SETTINGS, whatsappEnabled: false, preferredChannel: "EMAIL" }, consent: { email: true, whatsapp: true }, owner: { mobile: OWNER.mobile } }).reason).toBe(
      "El propietario no tiene correo registrado."
    );
  });
});

describe("ventana y momento del aviso", () => {
  it("la ventana incluye el inicio y excluye el fin", () => {
    expect(isWithinWindow(8 * 60, SETTINGS)).toBe(true);
    expect(isWithinWindow(19 * 60 + 59, SETTINGS)).toBe(true);
    expect(isWithinWindow(20 * 60, SETTINGS)).toBe(false);
    expect(isWithinWindow(7 * 60, SETTINGS)).toBe(false);
  });

  it("sale 24 horas antes, o ya si la cita se agendó con menos anticipación; con menos de 2 horas no sale", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    expect(appointmentScheduleAt("2027-01-12T15:00:00Z", 24, now).toISOString()).toBe("2027-01-11T15:00:00.000Z");
    expect(appointmentScheduleAt("2027-01-10T20:00:00Z", 24, now)).toBe(now);
    expect(appointmentStillUseful("2027-01-10T13:59:00Z", now)).toBe(false);
    expect(appointmentStillUseful("2027-01-10T14:00:00Z", now)).toBe(true);
  });
});

describe("textos", () => {
  it("el aviso de cita dice la clínica, la mascota, el día, la hora, el veterinario y cómo dejar de recibirlos, sin datos clínicos", () => {
    const { subject, text } = buildMessage("APPOINTMENT", {
      clinicName: "Clínica Norte",
      clinicPhone: "604 111 2233",
      ownerName: "Ana",
      petName: "Toby",
      date: "2026-12-28",
      minutes: 15 * 60 + 30,
      kind: "CONTROL",
      vetName: "Vera Vet",
    });
    expect(subject).toBe("Recordatorio: cita de Toby en Clínica Norte");
    expect(text).toBe(
      "Hola, Ana. Clínica Norte te recuerda la cita de control de Toby el lunes 28 de diciembre a las 3:30 p. m. con Vera Vet. Si necesitas cambiarla, llama al 604 111 2233. Si no quieres recibir estos mensajes, avísale a la clínica."
    );
  });

  it("el aviso de vacuna dice la vacuna y la fecha", () => {
    const { text } = buildMessage("VACCINE_DUE", { clinicName: "Clínica Norte", clinicPhone: "604", ownerName: "Ana", petName: "Toby", date: "2027-01-04", vaccine: "Rabia" });
    expect(text).toContain("la próxima dosis de Rabia de Toby es el lunes 4 de enero");
    expect(longDate("2027-07-20")).toBe("martes 20 de julio");
    expect(clockLabel(0)).toBe("12:00 a. m.");
    expect(clockLabel(12 * 60 + 5)).toBe("12:05 p. m.");
  });

  it("el aviso de desparasitación dice la mascota y la fecha, sin el producto (ADR-0021)", () => {
    const { subject, text } = buildMessage("DEWORMING_DUE", { clinicName: "Clínica Norte", clinicPhone: "604", ownerName: "Ana", petName: "Luna", date: "2027-01-04" });
    expect(subject).toBe("Recordatorio: desparasitación de Luna en Clínica Norte");
    expect(text).toBe(
      "Hola, Ana. Clínica Norte te recuerda que a Luna le toca la desparasitación el lunes 4 de enero. Para agendarla, llama al 604. Si no quieres recibir estos mensajes, avísale a la clínica."
    );
  });
});
