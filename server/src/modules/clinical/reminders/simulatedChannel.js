// Canal simulado de los recordatorios (ADR-0018, decisión 9): responde como un proveedor de correo o de
// WhatsApp para el desarrollo, las pruebas y el recorrido e2e, sin salir del servidor. El texto queda
// guardado en el aviso para verlo en pantalla.
//
// Las credenciales (opcionales) eligen la respuesta, para probar cada camino:
//   { "simulate": "reject" }  el proveedor rechaza el destino (falla definitiva: FAILED)
//   { "simulate": "error" }   el proveedor no responde (falla pasajera: se reintenta) y la prueba falla
//   sin credenciales, o cualquier otro valor: aceptado, con una referencia de prueba.
export const SIMULATED = "SIMULATED";

const mode = (credentials) => (credentials && typeof credentials === "object" ? credentials.simulate : null);

export const simulatedChannel = Object.freeze({
  name: SIMULATED,
  label: "Envío simulado (pruebas)",

  /** message: { channel, to, subject, text, reference }. */
  async send(message, credentials) {
    const simulate = mode(credentials);
    if (simulate === "error") throw new Error("El servicio de envío simulado no respondió.");
    if (simulate === "reject") return { status: "REJECTED", message: "Rechazo simulado: el destino no recibe mensajes." };
    return { status: "ACCEPTED", providerRef: `SIM-${message.reference}` };
  },
});
