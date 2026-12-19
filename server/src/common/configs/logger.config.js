// Log técnico (Winston): diagnóstico, no evidencia de negocio (ADR-0002, decisión 11).
// Nunca se registra el body de una ruta con contraseñas, tokens o códigos.
import path from "node:path";
import winston from "winston";
import { SERVER_ROOT } from "../../bootstrap/loadEnv.js";

const isTest = process.env.NODE_ENV === "test";

const transports = [
  new winston.transports.Console({
    silent: isTest,
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.printf(({ level, message, timestamp }) => `${timestamp} ${level}: ${message}`)
    ),
  }),
];

if (!isTest) {
  transports.push(
    new winston.transports.File({
      filename: path.join(SERVER_ROOT, "logs", "error.log"),
      level: "error",
      maxsize: 5_000_000,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(SERVER_ROOT, "logs", "app.log"),
      maxsize: 5_000_000,
      maxFiles: 5,
    })
  );
}

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "production" ? "info" : "http"),
  format: winston.format.combine(
    winston.format.timestamp({ format: () => new Date().toLocaleString("sv-SE") }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports,
});
