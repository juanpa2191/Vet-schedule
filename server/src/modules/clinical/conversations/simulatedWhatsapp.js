// Proveedor simulado de WhatsApp (ADR-0023, decisión 10): responde como la Cloud API de Meta para el
// desarrollo, las pruebas y el recorrido e2e, sin salir del servidor. Como el canal simulado de los
// recordatorios (simulatedChannel.js), las credenciales de prueba eligen la respuesta:
//   { "simulate": "reject" }  el proveedor rechaza el envío (falla definitiva: FAILED)
//   { "simulate": "error" }   el proveedor no responde (lanza: FAILED con "Reintentar")
//   sin credenciales, o cualquier otro valor: aceptado, con el id de prueba SIM-<cms_id> y ya entregado
//   (state "DELIVERED"; decisión 10: no hay un teléfono real que confirme la entrega por el webhook).
// downloadMedia devuelve un archivo mínimo válido según el id: "…pdf…" un PDF, "…audio…" un OGG y
// cualquier otro una foto PNG de 1×1 píxel.
export const SIMULATED = "SIMULATED";

const TINY_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const TINY_PDF = Buffer.from("%PDF-1.4\n%%EOF\n");
const TINY_OGG = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(24)]);

const mode = (account) => {
  const credentials = account?.credentials;
  return credentials && typeof credentials === "object" ? credentials.simulate : null;
};

export const simulatedWhatsapp = Object.freeze({
  name: SIMULATED,
  label: "WhatsApp simulado (pruebas)",

  /** message: { cmsId, to (E.164), type: "TEXT" | "TEMPLATE", text, template? }. */
  async send(message, account) {
    const simulate = mode(account);
    if (simulate === "error") throw new Error("El servicio de WhatsApp simulado no respondió.");
    if (simulate === "reject") return { status: "REJECTED", message: "Rechazo simulado: el número no recibe mensajes de WhatsApp." };
    return { status: "ACCEPTED", providerId: `SIM-${message.cmsId}`, state: "DELIVERED" };
  },

  async downloadMedia(mediaId, account) {
    if (mode(account) === "error") throw new Error("El servicio de WhatsApp simulado no respondió.");
    const id = String(mediaId ?? "").toLowerCase();
    if (id.includes("pdf")) return { buffer: TINY_PDF, mime: "application/pdf" };
    if (id.includes("audio")) return { buffer: TINY_OGG, mime: "audio/ogg" };
    return { buffer: TINY_PNG, mime: "image/png" };
  },
});
