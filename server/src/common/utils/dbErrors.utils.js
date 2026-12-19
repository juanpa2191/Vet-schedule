// Clasificación única de errores de la BD (DEC-015), usada por transaction.service.js y por
// error.middleware.js para que no discrepen. Las formas son las que entrega el adapter mariadb de
// Prisma 7 contra MySQL real (fixtures en test/helpers/dbErrors.fixtures.js), no las documentadas.

const driverCode = (err) =>
  String(err?.cause?.originalCode ?? err?.meta?.driverAdapterError?.cause?.originalCode ?? err?.errno ?? err?.cause?.code ?? "");

const causeKind = (err) => err?.cause?.kind ?? err?.meta?.driverAdapterError?.cause?.kind;

export const isDeadlock = (err) =>
  err?.code === "P2034" || driverCode(err) === "1213" || causeKind(err) === "TransactionWriteConflict";

export const isLockWaitTimeout = (err) => driverCode(err) === "1205";

export const isUniqueViolation = (err) =>
  err?.code === "P2002" || driverCode(err) === "1062" || causeKind(err) === "UniqueConstraintViolation";

export const isForeignKeyViolation = (err) =>
  err?.code === "P2003" || ["1451", "1452"].includes(driverCode(err)) || causeKind(err) === "ForeignKeyConstraintViolation";

export const isRecordNotFound = (err) => err?.code === "P2025";

export const isConnectionError = (err) =>
  ["P1001", "P1017", "P2024"].includes(err?.code) ||
  ["ECONNREFUSED", "ETIMEDOUT", "ER_GET_CONNECTION_TIMEOUT"].includes(err?.code) ||
  ["ECONNREFUSED", "ER_GET_CONNECTION_TIMEOUT"].includes(err?.cause?.code) ||
  causeKind(err) === "DatabaseNotReachable";

/** Nombre del índice UNIQUE violado, para el mensaje de DEC-036. */
export const uniqueConstraintName = (err) => {
  const target =
    err?.meta?.target ??
    err?.meta?.driverAdapterError?.cause?.constraint?.index ??
    err?.cause?.constraint?.index;
  if (typeof target === "string") return target;
  if (target && typeof target === "object" && !Array.isArray(target) && target.index) return target.index;
  const message = String(err?.cause?.originalMessage ?? err?.meta?.driverAdapterError?.cause?.originalMessage ?? err?.message ?? "");
  const match = /for key '(?:\w+\.)?(\w+)'/.exec(message);
  return match ? match[1] : null;
};
