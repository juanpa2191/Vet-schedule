import { deadlock, foreignKeyViolation, lockWaitTimeout, uniqueViolation } from "../../helpers/dbErrors.fixtures.js";
import {
  isDeadlock,
  isForeignKeyViolation,
  isLockWaitTimeout,
  isUniqueViolation,
  uniqueConstraintName,
} from "../../../src/common/utils/dbErrors.utils.js";

describe("dbErrors.utils con las formas reales del adapter (DEC-015)", () => {
  it("reconoce el interbloqueo que llega como P2010 con kind TransactionWriteConflict", () => {
    expect(isDeadlock(deadlock())).toBe(true);
    expect(isLockWaitTimeout(deadlock())).toBe(false);
  });

  it("reconoce la espera de bloqueo agotada (1205)", () => {
    expect(isLockWaitTimeout(lockWaitTimeout())).toBe(true);
    expect(isDeadlock(lockWaitTimeout())).toBe(false);
  });

  it("reconoce el duplicado y el nombre del índice violado", () => {
    expect(isUniqueViolation(uniqueViolation())).toBe(true);
    expect(uniqueConstraintName(uniqueViolation())).toBe("uq_profiles_clinic_name_active");
  });

  it("toma el índice del mensaje de MySQL si no viene estructurado", () => {
    const err = { message: "Duplicate entry 'x' for key 'tbl_users.uq_users_email_active'" };
    expect(uniqueConstraintName(err)).toBe("uq_users_email_active");
  });

  it("reconoce la FK inexistente", () => {
    expect(isForeignKeyViolation(foreignKeyViolation())).toBe(true);
  });
});
