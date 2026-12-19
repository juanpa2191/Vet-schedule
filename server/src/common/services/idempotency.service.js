// Idempotencia por clave en creación y transición (DEC-016). La clave viaja en el encabezado
// Idempotency-Key y se guarda en la propia fila creada junto con la huella del contenido.
//
// | Situación                                   | Respuesta                                  |
// | Clave nueva                                 | Se ejecuta; la clave queda en la fila      |
// | Misma clave, mismo contenido, mismo autor   | La misma respuesta, sin ejecutar nada      |
// | Misma clave, otro contenido u otro autor    | 422, sin revelar la entidad ajena          |
// | Dos peticiones simultáneas con la clave     | La perdedora devuelve el resultado ganador |
import crypto from "node:crypto";
import { prisma } from "../configs/prismaClient.js";
import { httpError } from "../utils/httpError.utils.js";

export const IDEMPOTENCY_HEADER = "Idempotency-Key";

// Nunca entran en la huella: se guarda y permitiría probar contraseñas (DEC-016, "Descartado").
const EXCLUDED_FROM_HASH = new Set(["password", "newPassword", "currentPassword", "usePassword"]);

const stableStringify = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((key) => !EXCLUDED_FROM_HASH.has(key) && value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
};

export const payloadHash = (payload) => crypto.createHash("sha256").update(stableStringify(payload)).digest("hex");

const reusedKeyError = () =>
  httpError(422, "La clave de idempotencia ya se usó con otros datos. Cierra el formulario y vuelve a intentarlo.");

/**
 * @param {object} args
 * @param {object} args.target  { model, keyField, hashField, ownerField, replay(row) }: dónde vive la clave
 *                              y cómo reconstruir la respuesta original desde la fila.
 * @param {string|null} args.key  Clave del encabezado. null → se ejecuta sin idempotencia (editar).
 * @param {number} args.ownerId   Autor de la petición (req.user.useId).
 * @param {object} args.payload   Contenido que define "la misma petición".
 * @param {(idempotencyData: object) => Promise<any>} args.execute  Operación; debe guardar idempotencyData en la fila.
 */
export const runIdempotent = async ({ target, key, ownerId, payload, execute }) => {
  if (!key) return execute({});

  const hash = payloadHash(payload);
  const findExisting = () => prisma[target.model].findUnique({ where: { [target.keyField]: key } });

  const resolveExisting = (row) => {
    if (row[target.hashField] !== hash || row[target.ownerField] !== ownerId) throw reusedKeyError();
    return target.replay(row);
  };

  // La clave se busca antes que cualquier validación de duplicados: si no, el reintento de una
  // creación exitosa respondería "ya existe".
  const existing = await findExisting();
  if (existing) return resolveExisting(existing);

  try {
    return await execute({ [target.keyField]: key, [target.hashField]: hash });
  } catch (err) {
    const winner = await findExisting().catch(() => null);
    if (winner) return resolveExisting(winner);
    throw err;
  }
};
