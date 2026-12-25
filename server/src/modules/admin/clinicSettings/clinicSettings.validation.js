import { body } from "express-validator";
import { optionalText, requiredText } from "../../../common/utils/validation.utils.js";
import { isValidNit } from "../../../common/utils/taxId.utils.js";
import { isValidPhone } from "../../../common/utils/phone.utils.js";
import { isValidTimezone } from "./clinicSettingsTerms.js";

export const saveClinicSettingsSchema = [
  requiredText("name", "El nombre", 150),
  requiredText("taxId", "El NIT", 20)
    .custom((value) => isValidNit(value))
    .withMessage("El NIT debe tener el formato 900123456-8 y un dígito de verificación correcto."),
  requiredText("address", "La dirección", 200),
  requiredText("city", "La ciudad", 100),
  requiredText("phone", "El teléfono", 30)
    .custom((value) => isValidPhone(value))
    .withMessage("El teléfono debe tener al menos 7 dígitos."),
  optionalText("email", "El correo", 150)
    .if((value) => Boolean(value))
    .isEmail()
    .withMessage("Correo inválido."),
  body("timezone").isString().custom((value) => isValidTimezone(value)).withMessage("Zona horaria inválida."),
  body("inventoryExpiryDays")
    .optional({ values: "null" })
    .isInt({ min: 1, max: 365 })
    .withMessage('Los días para "por vencer" van de 1 a 365.')
    .toInt(),
  ...["dewormInternalDays", "dewormExternalDays"].map((field) =>
    body(field)
      .optional({ values: "null" })
      .isInt({ min: 7, max: 365 })
      .withMessage(field === "dewormInternalDays" ? "Los días de la desparasitación interna van de 7 a 365." : "Los días de la desparasitación externa van de 7 a 365.")
      .toInt()
  ),
];
