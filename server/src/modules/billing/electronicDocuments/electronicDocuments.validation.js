// Validación de los documentos electrónicos (ADR-0017, decisión 12).
import { body } from "express-validator";
import { requiredId } from "../../../common/utils/validation.utils.js";

export const resendDocumentSchema = [requiredId(body, "edcId", "El documento electrónico")];
