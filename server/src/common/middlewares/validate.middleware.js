// Corta con 400 si el esquema de express-validator falla (ENDPOINT_STANDARD, paso 3).
import { validationResult } from "express-validator";

export const validate = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array({ onlyFirstError: true }).map((error) => ({ field: error.path, message: error.msg }));
  return res.status(400).json({ success: false, message: errors[0].message, errors });
};
