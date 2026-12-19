import { jest } from "@jest/globals";
import { deadlock, foreignKeyViolation, lockWaitTimeout, uniqueViolation } from "../../helpers/dbErrors.fixtures.js";

const { createErrorMiddleware } = await import("../../../src/common/middlewares/error.middleware.js");
const { UNIQUES } = await import("../../../src/modules/main.uniques.js");
const errorMiddleware = createErrorMiddleware({ duplicateMessages: UNIQUES.messages });

const run = (err) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  errorMiddleware(err, { method: "POST", originalUrl: "/api/x" }, res, () => {});
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

describe("error.middleware (ERROR_HANDLING_STANDARD)", () => {
  it("devuelve el mensaje curado de un error con statusCode", () => {
    const err = Object.assign(new Error("No se encontró el perfil."), { statusCode: 404 });
    expect(run(err)).toEqual({ status: 404, body: { success: false, message: "No se encontró el perfil." } });
  });

  it("lee también .status", () => {
    expect(run(Object.assign(new Error("Prohibido"), { status: 403 })).status).toBe(403);
  });

  it("traduce los errores de BD sin filtrar el texto del driver", () => {
    const dup = run(uniqueViolation());
    expect(dup).toMatchObject({ status: 409, body: { message: "Ya existe un perfil con ese nombre." } });
    expect(JSON.stringify(dup.body)).not.toContain("Duplicate entry");
    expect(run(foreignKeyViolation()).status).toBe(400);
    expect(run(deadlock()).status).toBe(409);
    expect(run(lockWaitTimeout()).status).toBe(503);
  });

  it("incluye data solo cuando el error la trae", () => {
    const err = Object.assign(new Error("Duplicado"), { statusCode: 409, data: { proId: 3 } });
    expect(run(err).body.data).toEqual({ proId: 3 });
  });

  it("un error sin código responde 500", () => {
    expect(run(new Error("boom")).status).toBe(500);
  });
});
