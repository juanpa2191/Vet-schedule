// Traduce todo error a HTTP (ERROR_HANDLING_STANDARD). Va siempre al final de app.js.
// app.js le pasa los mensajes de duplicado de modules/main.uniques.js: common/ no importa módulos.
// - .statusCode / .status → mensaje curado, tal cual.
// - Errores de BD → código y mensaje seguro (el texto del driver nunca llega al cliente).
// - Sin código → 500; en producción, mensaje genérico y sin stack.
import { ENV } from "../configs/env.config.js";
import { logger } from "../configs/logger.config.js";
import { duplicateMessageFor } from "../constants/uniqueConstraints.constants.js";
import {
  isConnectionError,
  isDeadlock,
  isForeignKeyViolation,
  isLockWaitTimeout,
  isRecordNotFound,
  isUniqueViolation,
  uniqueConstraintName,
} from "../utils/dbErrors.utils.js";

const classify = (err, duplicateMessages) => {
  const status = err.statusCode ?? err.status;
  if (status && status < 500) return { status, message: err.message, data: err.data };
  if (isLockWaitTimeout(err)) return { status: 503, message: "El registro está ocupado por otra operación. Intenta de nuevo." };
  if (isDeadlock(err)) return { status: 409, message: "Otra operación modificó los mismos datos. Intenta de nuevo." };
  if (isUniqueViolation(err)) return { status: 409, message: duplicateMessageFor(duplicateMessages, uniqueConstraintName(err)) };
  if (isForeignKeyViolation(err)) return { status: 400, message: "Un dato relacionado no existe o está en uso." };
  if (isRecordNotFound(err)) return { status: 404, message: "No se encontró el registro." };
  if (isConnectionError(err)) return { status: 503, message: "La base de datos no está disponible. Intenta en unos minutos." };
  if (err.type === "entity.parse.failed") return { status: 400, message: "El cuerpo de la petición no es JSON válido." };
  if (err.type === "entity.too.large") return { status: 413, message: "La petición es demasiado grande." };
  if (status) return { status, message: err.message };
  return { status: 500, message: err.message };
};

// Express reconoce el manejador de errores por sus 4 argumentos: _next se declara aunque no se use.
export const createErrorMiddleware = ({ duplicateMessages }) => (err, req, res, _next) => {
  const { status, message, data } = classify(err, duplicateMessages);
  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} → ${status}: ${err.stack || err.message}`);
  }
  const body = { success: false, message };
  if (status === 500 && ENV.isProduction) body.message = "Ocurrió un error inesperado. Intenta de nuevo.";
  if (data !== undefined) body.data = data;
  if (!ENV.isProduction && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
};
