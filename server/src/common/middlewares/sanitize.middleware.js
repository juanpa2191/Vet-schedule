// Limpieza de entrada (DEC-011): quita claves que permiten contaminar prototipos en body, query y params.
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const clean = (value, depth = 0) => {
  // El cuerpo crudo del webhook de WhatsApp (Buffer, ADR-0023) no tiene claves que limpiar.
  if (!value || typeof value !== "object" || Buffer.isBuffer(value) || depth > 20) return value;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) delete value[key];
    else clean(value[key], depth + 1);
  }
  return value;
};

export const sanitizeInput = (req, _res, next) => {
  clean(req.body);
  clean(req.query);
  clean(req.params);
  next();
};
