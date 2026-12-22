// Validación de las clínicas de la plataforma (ADR-0015). Los datos de la clínica son los mismos que
// edita cada clínica en admin/clinicSettings: se reutilizan sus reglas, la misma tabla y los mismos campos.
import { body, query } from "express-validator";
import { emailRule, idempotencyKeyRule, optionalText, paginationRules, requiredId, requiredText, statusRule } from "../../../common/utils/validation.utils.js";
import { saveClinicSettingsSchema } from "../../admin/clinicSettings/clinicSettings.validation.js";

export const paginationClinicsSchema = [
  ...paginationRules(),
  optionalText("name", "Nombre", 150),
  optionalText("taxId", "NIT", 20),
  optionalText("city", "Ciudad", 100),
];

export const getClinicSchema = [requiredId(query, "cliId", "La clínica")];

export const createClinicSchema = [
  ...saveClinicSettingsSchema,
  requiredText("adminName", "El nombre del administrador", 100),
  requiredText("adminLastname", "El apellido del administrador", 100),
  emailRule("adminEmail"),
  idempotencyKeyRule(() => true),
];

export const updateClinicSchema = [requiredId(body, "cliId", "La clínica"), ...saveClinicSettingsSchema];

export const changeStatusClinicSchema = [requiredId(body, "cliId", "La clínica"), statusRule("staId")];
