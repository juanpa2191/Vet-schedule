// Validación de los adjuntos (ADR-0020, "Validaciones"). Los campos de la subida llegan como texto del
// formulario multipart; el archivo (tipo por el contenido y tamaño) lo revisa el service. Lo que depende
// de la BD (mascota y registro de la clínica, registro de la misma mascota y no anulado, tope de 20) va
// en el service, bajo el bloqueo.
import { body, header, query } from "express-validator";
import { optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isValidVoidReason, PET_PHOTO_CATEGORY, TITLE_MAX, UPLOAD_CATEGORIES, VOID_REASON_MAX, VOID_REASON_MIN } from "./attachmentsTerms.js";

const blankToNull = (value) => (value === "" ? null : value);

/** La clave viaja en el encabezado (DEC-016); en la subida es obligatoria. */
export const uploadKeyRule = header(IDEMPOTENCY_HEADER).isUUID().withMessage("Falta el encabezado Idempotency-Key (UUID) para subir.");

export const uploadAttachmentSchema = [
  requiredId(body, "petId", "La mascota"),
  optionalIdRule(body, "clrId", "El registro clínico"),
  body("category").isIn(UPLOAD_CATEGORIES).withMessage("Elige la categoría: foto, laboratorio, imagen diagnóstica, documento u otro."),
  body("title")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: TITLE_MAX })
    .withMessage(`El título admite hasta ${TITLE_MAX} caracteres.`),
  body("takenOn").optional({ values: "falsy" }).customSanitizer(blankToNull).custom((value) => value === null || isDateOnly(value)).withMessage("La fecha del examen o de la foto no es válida."),
  uploadKeyRule,
];

export const listAttachmentsSchema = [
  requiredId(query, "petId", "La mascota"),
  optionalIdRule(query, "clrId", "El registro clínico"),
  query("category").optional({ values: "falsy" }).isIn([...UPLOAD_CATEGORIES, PET_PHOTO_CATEGORY]).withMessage("La categoría no es válida."),
  query("includeVoided").optional().isBoolean().withMessage("includeVoided debe ser true o false.").toBoolean(),
  query("page").optional().isInt({ min: 1 }).withMessage("page debe ser un entero positivo.").toInt(),
  query("limit").optional().isInt({ min: 1 }).withMessage("limit debe ser un entero positivo.").toInt(),
];

export const getAttachmentFileSchema = [
  requiredId(query, "attId", "El adjunto"),
  query("download").optional().isBoolean().withMessage("download debe ser true o false.").toBoolean(),
];

export const voidAttachmentSchema = [
  requiredId(body, "attId", "El adjunto"),
  body("reason").custom(isValidVoidReason).withMessage(`El motivo debe tener entre ${VOID_REASON_MIN} y ${VOID_REASON_MAX} caracteres.`),
];

export const savePetPhotoSchema = [requiredId(body, "petId", "La mascota"), uploadKeyRule];

export const getPetPhotoSchema = [requiredId(query, "petId", "La mascota"), query("download").optional().isBoolean().toBoolean()];
