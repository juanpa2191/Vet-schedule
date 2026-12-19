// Identificadores de las tablas (ADR-0014): UUID versión 7 (RFC 9562), generado en el servidor.
// Ordenado por tiempo: los registros nuevos van al final del índice principal, como con un
// autoincremental. Dentro del mismo milisegundo un contador de 12 bits (rand_a) mantiene el orden,
// así que el orden del texto es el orden de creación en este proceso.
import { randomBytes } from "node:crypto";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_SEQUENCE = 0xfff;

let lastMs = -1;
let sequence = 0;

const nextTimestamp = () => {
  const now = Date.now();
  if (now > lastMs) {
    lastMs = now;
    // Arranca en la mitad baja para dejar lugar a muchos ids en el mismo milisegundo.
    sequence = randomBytes(2).readUInt16BE(0) & 0x7ff;
  } else if (sequence < MAX_SEQUENCE) {
    sequence += 1;
  } else {
    // Contador agotado o reloj que retrocede: se avanza el milisegundo lógico.
    lastMs += 1;
    sequence = 0;
  }
  return { ms: lastMs, seq: sequence };
};

/** UUID v7 nuevo, en minúsculas y con guiones (36 caracteres). */
export const newId = () => {
  const { ms, seq } = nextTimestamp();
  const bytes = randomBytes(16);
  bytes.writeUIntBE(ms, 0, 6);
  bytes[6] = 0x70 | (seq >> 8);
  bytes[7] = seq & 0xff;
  bytes[8] = 0x80 | (bytes[8] & 0x3f);
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** ¿Es un UUID bien formado (versiones 1 a 8, minúsculas)? */
export const isId = (value) => typeof value === "string" && UUID_PATTERN.test(value);
