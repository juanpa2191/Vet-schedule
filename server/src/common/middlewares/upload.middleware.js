// Subida de un archivo en multipart/form-data (ADR-0020, decisión 4; DEC-049). `multer` en memoria: un
// solo archivo en el campo `file`, cortado por tamaño antes de terminar de leerlo. Se monta solo en las
// rutas que reciben archivos, después de verifyToken y requirePermission; el JSON global sigue en 1 MB.
// El tipo NO se decide aquí: lo reconoce el service por el contenido del archivo.
import multer from "multer";

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_SIZE_MESSAGE = "El archivo pesa más de 10 MB.";

const reply = (res, status, message) => res.status(status).json({ success: false, message });

/**
 * Middleware que deja el archivo en `req.file` ({ buffer, originalname, size }) y los demás campos del
 * formulario, como texto, en `req.body`. Un archivo de más de `maxBytes` responde 413; otro campo de
 * archivo, más de un archivo o un formulario mal armado, 400.
 */
export const uploadSingleFile = ({ maxBytes = DEFAULT_MAX_BYTES, sizeMessage = DEFAULT_SIZE_MESSAGE } = {}) => {
  const parse = multer({
    storage: multer.memoryStorage(),
    // Los navegadores mandan el nombre del archivo en UTF-8 sin declararlo.
    defParamCharset: "utf8",
    limits: { fileSize: maxBytes, files: 1, fields: 20, fieldSize: 4096, parts: 22 },
  }).single("file");

  return (req, res, next) =>
    parse(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") return reply(res, 413, sizeMessage);
        if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") return reply(res, 400, "Envía un solo archivo en el campo file.");
        return reply(res, 400, "El formulario de la subida no es válido.");
      }
      // Cuerpo multipart cortado o mal formado (busboy).
      if (/multipart|boundary|unexpected end/i.test(err.message ?? "")) return reply(res, 400, "El formulario de la subida no es válido.");
      return next(err);
    });
};
