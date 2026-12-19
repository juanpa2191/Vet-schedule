// Validación de mascotas (ADR-0008, "Validaciones"). Las reglas que dependen de "hoy" o de la BD
// (no futura, raza de la especie, propietario activo) las aplica el service.
import { body, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, optionalText, paginationRules, requiredId, requiredText, saveId, statusRule } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { MAX_AGE_YEARS, PET_SEXES, REPRODUCTIVE_STATUSES } from "./petsTerms.js";

const isCreate = (req) => isNewRecord(req.body.petId);
const blank = (value) => value === undefined || value === null || value === "";

export const paginationPetsSchema = [
  ...paginationRules(),
  optionalText("search", "La búsqueda", 100),
  optionalIdRule(body, "ownId", "El propietario"),
  optionalIdRule(body, "speId", "La especie"),
];

export const getPetSchema = [requiredId(query, "petId", "La mascota")];

export const savePetSchema = [
  saveId("petId"),
  requiredId(body, "ownId", "El propietario"),
  requiredText("name", "El nombre", 80),
  optionalIdRule(body, "speId", "La especie"),
  optionalText("speciesOther", "La especie", 80),
  body("speId").custom((value, { req }) => {
    if (blank(value) === blank(req.body.speciesOther)) throw new Error("Elige la especie del catálogo o escríbela, una de las dos.");
    return true;
  }),
  optionalIdRule(body, "breId", "La raza"),
  optionalText("breedOther", "La raza", 80),
  body("breId").custom((value, { req }) => {
    if (!blank(value) && !blank(req.body.breedOther)) throw new Error("Elige la raza del catálogo o escríbela, no las dos.");
    if (!blank(value) && blank(req.body.speId)) throw new Error("Una raza del catálogo necesita una especie del catálogo.");
    return true;
  }),
  body("sex").optional({ values: "falsy" }).isIn(PET_SEXES).withMessage("El sexo no es válido."),
  body("reproductiveStatus").optional({ values: "falsy" }).isIn(REPRODUCTIVE_STATUSES).withMessage("El estado reproductivo no es válido."),
  body("birthDate").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha de nacimiento no es válida."),
  body("approxYears").optional({ values: "null" }).isInt({ min: 0, max: MAX_AGE_YEARS }).withMessage(`Los años van de 0 a ${MAX_AGE_YEARS}.`).toInt(),
  body("approxMonths").optional({ values: "null" }).isInt({ min: 0, max: 11 }).withMessage("Los meses van de 0 a 11.").toInt(),
  body("birthDate").custom((value, { req }) => {
    if (!blank(value) && (!blank(req.body.approxYears) || !blank(req.body.approxMonths))) {
      throw new Error("Da la fecha de nacimiento o la edad aproximada, no las dos.");
    }
    return true;
  }),
  optionalText("color", "El color", 80),
  body("microchip").optional({ values: "falsy" }).matches(/^\d{15}$/).withMessage("El microchip lleva 15 dígitos."),
  optionalText("temperament", "El temperamento", 255),
  optionalText("diet", "La alimentación", 255),
  idempotencyKeyRule(isCreate),
];

export const setDeceasedPetSchema = [
  requiredId(body, "petId", "La mascota"),
  body("deceasedAt").optional({ values: "null" }).custom(isDateOnly).withMessage("La fecha de fallecimiento no es válida."),
];

export const changeStatusPetSchema = [requiredId(body, "petId", "La mascota"), statusRule("staId")];

export const deletePetSchema = [requiredId(body, "petId", "La mascota")];
