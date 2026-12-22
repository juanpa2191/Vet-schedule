// Errores capturados contra MySQL real con Prisma 7 + @prisma/adapter-mariadb (2026-12-01), no las
// formas documentadas (DEC-015). Si el adapter cambia, se vuelven a capturar.

const known = (code, cause, extra = {}) => {
  const err = new Error(`Prisma ${code}`);
  err.name = "PrismaClientKnownRequestError";
  err.code = code;
  err.meta = { driverAdapterError: { name: "DriverAdapterError", cause }, ...extra };
  return err;
};

export const uniqueViolation = () =>
  known(
    "P2002",
    {
      originalCode: "1062",
      originalMessage: "Duplicate entry 'Operador' for key 'tbl_profiles.uq_profiles_clinic_name_active'",
      kind: "UniqueConstraintViolation",
      constraint: { index: "uq_profiles_clinic_name_active" },
      table: "tbl_profiles",
    },
    { modelName: "tbl_profiles" }
  );

export const foreignKeyViolation = () =>
  known("P2003", {
    originalCode: "1452",
    originalMessage: "Cannot add or update a child row: a foreign key constraint fails",
    kind: "ForeignKeyConstraintViolation",
    constraint: { fields: ["sta_id"] },
  });

export const lockWaitTimeout = () =>
  known("P2010", {
    originalCode: "1205",
    originalMessage: "Lock wait timeout exceeded; try restarting transaction",
    kind: "mysql",
    code: 1205,
    state: "HY000",
  });

export const deadlock = () =>
  known("P2010", {
    originalCode: "1213",
    originalMessage: "Deadlock found when trying to get lock; try restarting transaction",
    kind: "TransactionWriteConflict",
  });
