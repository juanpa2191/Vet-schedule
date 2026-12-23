// Proveedor tecnológico simulado (ADR-0017, decisión 11): responde como un proveedor de factura
// electrónica para el desarrollo, las pruebas y el recorrido e2e, sin salir del servidor. No es un
// documento fiscal: su CUFE empieza por "SIM-".
//
// Las credenciales (opcionales) eligen la respuesta, para probar cada camino:
//   { "simulate": "reject" }  la DIAN rechaza el documento (REJECTED, con su mensaje)
//   { "simulate": "error" }   el proveedor no responde (lanza: SEND_ERROR) y la prueba de conexión falla
//   sin credenciales, o cualquier otro valor: aceptado con un CUFE de prueba.
import crypto from "node:crypto";

export const SIMULATED = "SIMULATED";

const mode = (credentials) => (credentials && typeof credentials === "object" ? credentials.simulate : null);

export const simulatedAdapter = Object.freeze({
  name: SIMULATED,
  label: "Proveedor simulado (pruebas)",

  async testConnection(credentials) {
    if (mode(credentials) === "error") return { ok: false, message: "El proveedor simulado no respondió a la prueba de conexión." };
    return { ok: true, message: "Conexión correcta con el proveedor simulado." };
  },

  /** document: lo que arma electronicDocumentsTerms.buildDocument (tipo, número, emisor, comprador, líneas, totales). */
  async emit(document, credentials) {
    const simulate = mode(credentials);
    if (simulate === "error") throw new Error("El proveedor simulado no respondió.");
    if (simulate === "reject") {
      return { status: "REJECTED", providerRef: `SIM-${document.number}`, messages: ["Rechazo simulado: la DIAN no validó el documento."] };
    }
    const cufe = crypto
      .createHash("sha384")
      .update([document.type, document.number, document.issuer.taxId, document.totals.total, document.issuedAt].join("|"))
      .digest("hex");
    return { status: "ACCEPTED", providerRef: `SIM-${document.number}`, cufe: `SIM-${cufe.slice(0, 90)}`, messages: [], pdfUrl: null, xmlUrl: null };
  },
});
