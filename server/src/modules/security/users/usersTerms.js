// Reglas puras de usuarios, sin BD (MODULE_STANDARD: <módulo>Terms.js).
// Firma del veterinario (ADR-0005, decisión 5): PNG o JPEG de hasta 200 KB, reconocido por su
// contenido (cabecera del archivo), nunca por la extensión ni por lo que el cliente diga del tipo.

export const SIGNATURE_MAX_BYTES = 200 * 1024;

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_HEADER = [0xff, 0xd8, 0xff];

const startsWith = (buffer, header) => header.every((byte, index) => buffer[index] === byte);

/** Tipo de la imagen por su cabecera, o null si no es PNG ni JPEG. */
export const detectImageMime = (buffer) => {
  if (startsWith(buffer, PNG_HEADER)) return "image/png";
  if (startsWith(buffer, JPEG_HEADER)) return "image/jpeg";
  return null;
};

/**
 * Convierte la imagen que manda el cliente (data URL o base64) en { buffer, mime, size }.
 * Lanza un Error con el mensaje para el usuario si no sirve.
 */
export const parseSignatureImage = (value) => {
  const base64 = String(value ?? "").replace(/^data:[\w/+.-]+;base64,/, "").replace(/\s/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error("La firma debe ser una imagen PNG o JPEG.");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length === 0) throw new Error("La firma debe ser una imagen PNG o JPEG.");
  if (buffer.length > SIGNATURE_MAX_BYTES) throw new Error("La firma admite hasta 200 KB.");
  const mime = detectImageMime(buffer);
  if (!mime) throw new Error("La firma debe ser una imagen PNG o JPEG.");
  return { buffer, mime, size: buffer.length };
};

/** Data URL para mostrar la firma en la pantalla de usuarios. */
export const toDataUrl = (mime, buffer) => `data:${mime};base64,${Buffer.from(buffer).toString("base64")}`;
