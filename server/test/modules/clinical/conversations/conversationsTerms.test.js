// Reglas puras de la bandeja de WhatsApp (ADR-0023): ventana de 24 horas, plantilla, número E.164, vista
// previa, avance de estados sin retroceder, tipo de archivo por el contenido y el proveedor simulado.
import {
  acceptedState,
  detectMediaMime,
  e164ToWaId,
  isAllowedMedia,
  isWindowOpen,
  nextOutboundState,
  previewOf,
  providerTime,
  resumeTemplateText,
  simulatedPhoneNumberId,
  statesBefore,
  unsupportedText,
  waIdToE164,
  windowEndsAt,
} from "../../../../src/modules/clinical/conversations/conversationsTerms.js";
import { simulatedWhatsapp } from "../../../../src/modules/clinical/conversations/simulatedWhatsapp.js";
import { whatsappProviderFor } from "../../../../src/modules/clinical/conversations/whatsappProviders.js";

const NOW = new Date("2027-01-11T15:00:00Z");
const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3_600_000);

describe("ventana de 24 horas (decisión 7)", () => {
  it("abierta hasta 24 horas después del último mensaje recibido; cerrada después o sin mensajes", () => {
    expect(isWindowOpen(hoursAgo(1), NOW)).toBe(true);
    expect(isWindowOpen(hoursAgo(23.99), NOW)).toBe(true);
    expect(isWindowOpen(hoursAgo(24), NOW)).toBe(false);
    expect(isWindowOpen(hoursAgo(30), NOW)).toBe(false);
    expect(isWindowOpen(null, NOW)).toBe(false);
  });

  it("windowEndsAt es el último recibido más 24 horas", () => {
    expect(windowEndsAt(hoursAgo(2)).toISOString()).toBe("2027-01-12T13:00:00.000Z");
    expect(windowEndsAt(null)).toBeNull();
  });
});

describe("números y textos", () => {
  it("wa_id → E.164 y de vuelta; lo que no es un número queda en null", () => {
    expect(waIdToE164("573001234567")).toBe("+573001234567");
    expect(waIdToE164("+573001234567")).toBe("+573001234567");
    expect(waIdToE164("0123")).toBeNull();
    expect(waIdToE164("abc")).toBeNull();
    expect(e164ToWaId("+573001234567")).toBe("573001234567");
  });

  it("la vista previa colapsa espacios y corta en 200 caracteres", () => {
    expect(previewOf("  hola\n\n  mundo ")).toBe("hola mundo");
    expect(previewOf("x".repeat(300))).toHaveLength(200);
    expect(previewOf("   ")).toBeNull();
  });

  it("la plantilla usa el primer nombre del propietario y el nombre de la clínica", () => {
    expect(resumeTemplateText({ ownerName: "Laura Gómez Pérez", clinicName: "Clínica Norte" })).toBe(
      "Hola Laura, te escribimos de Clínica Norte sobre tu mensaje. Responde este mensaje para seguir hablando."
    );
  });

  it("aviso de lo que la app no muestra", () => {
    expect(unsupportedText("video")).toBe("El propietario envió un video; míralo en el celular.");
    expect(unsupportedText("location")).toBe("El propietario envió una ubicación; míralo en el celular.");
    expect(unsupportedText("reaction")).toBe("El propietario envió un mensaje que la app no muestra; míralo en el celular.");
  });

  it("hora de WhatsApp en segundos Unix; si no sirve, ahora", () => {
    expect(providerTime("1798210800", NOW).toISOString()).toBe("2026-12-25T15:00:00.000Z");
    expect(providerTime("x", NOW)).toBe(NOW);
  });

  it("el número simulado de una clínica es SIM-<cli_id>", () => {
    expect(simulatedPhoneNumberId("abc")).toBe("SIM-abc");
  });
});

describe("estado de un saliente aceptado", () => {
  it("DELIVERED solo si el proveedor ya confirma la entrega; si no, SENT", () => {
    expect(acceptedState({ status: "ACCEPTED", providerId: "x", state: "DELIVERED" })).toBe("DELIVERED");
    expect(acceptedState({ status: "ACCEPTED", providerId: "x" })).toBe("SENT");
    expect(acceptedState({ status: "ACCEPTED", providerId: "x", state: "READ" })).toBe("SENT");
  });
});

describe("estados de un saliente: nunca retroceden", () => {
  it.each([
    ["PENDING", "sent", "SENT"],
    ["SENT", "delivered", "DELIVERED"],
    ["SENT", "read", "READ"],
    ["DELIVERED", "read", "READ"],
    ["PENDING", "read", "READ"],
    ["READ", "delivered", null],
    ["READ", "sent", null],
    ["DELIVERED", "sent", null],
    ["SENT", "sent", null],
    ["SENT", "failed", "FAILED"],
    ["PENDING", "failed", "FAILED"],
    ["DELIVERED", "failed", null],
    ["FAILED", "delivered", null],
    ["SENT", "deleted", null],
  ])("%s + %s → %s", (current, status, expected) => {
    expect(nextOutboundState(current, status)).toBe(expected);
  });

  it("la actualización condicionada solo acepta estados anteriores", () => {
    expect(statesBefore("READ")).toEqual(["PENDING", "SENT", "DELIVERED"]);
    expect(statesBefore("FAILED")).toEqual(["PENDING", "SENT"]);
  });
});

describe("archivos recibidos por el contenido (decisión 5)", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
  const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");
  const ogg = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(10)]);
  const m4a = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from("ftypM4A "), Buffer.alloc(8)]);
  const mp3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(10)]);
  const aac = Buffer.from([0xff, 0xf1, 0x50, 0x80, 0x00, 0x1f, 0xfc]);

  it("reconoce fotos, PDF y notas de voz", () => {
    expect(detectMediaMime(png)).toBe("image/png");
    expect(detectMediaMime(pdf)).toBe("application/pdf");
    expect(detectMediaMime(ogg)).toBe("audio/ogg");
    expect(detectMediaMime(m4a)).toBe("audio/mp4");
    expect(detectMediaMime(mp3)).toBe("audio/mpeg");
    expect(detectMediaMime(aac)).toBe("audio/aac");
    expect(detectMediaMime(Buffer.from("<html>"))).toBeNull();
  });

  it("el tipo del mensaje manda: una foto que es un PDF no sirve", () => {
    expect(isAllowedMedia("IMAGE", "image/png")).toBe(true);
    expect(isAllowedMedia("IMAGE", "application/pdf")).toBe(false);
    expect(isAllowedMedia("DOCUMENT", "application/pdf")).toBe(true);
    expect(isAllowedMedia("AUDIO", "audio/ogg")).toBe(true);
    expect(isAllowedMedia("AUDIO", null)).toBe(false);
  });
});

describe("proveedor simulado (decisión 10)", () => {
  it("está registrado en el puerto", () => {
    expect(whatsappProviderFor("SIMULATED")).toBe(simulatedWhatsapp);
    expect(whatsappProviderFor("OTRO")).toBeNull();
  });

  it("acepta con SIM-<cms_id> ya entregado, rechaza o cae según las credenciales de prueba", async () => {
    await expect(simulatedWhatsapp.send({ cmsId: "m1" }, { credentials: null })).resolves.toEqual({ status: "ACCEPTED", providerId: "SIM-m1", state: "DELIVERED" });
    await expect(simulatedWhatsapp.send({ cmsId: "m1" }, { credentials: { simulate: "reject" } })).resolves.toEqual(expect.objectContaining({ status: "REJECTED" }));
    await expect(simulatedWhatsapp.send({ cmsId: "m1" }, { credentials: { simulate: "error" } })).rejects.toThrow("no respondió");
  });

  it("descarga archivos mínimos válidos", async () => {
    expect(detectMediaMime((await simulatedWhatsapp.downloadMedia("media-1", {})).buffer)).toBe("image/png");
    expect(detectMediaMime((await simulatedWhatsapp.downloadMedia("doc-pdf", {})).buffer)).toBe("application/pdf");
    expect(detectMediaMime((await simulatedWhatsapp.downloadMedia("nota-audio", {})).buffer)).toBe("audio/ogg");
  });
});
