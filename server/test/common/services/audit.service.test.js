import { jest } from "@jest/globals";
import { isId } from "../../../src/common/utils/id.utils.js";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { writeAudit, diffFields, auditContext, AUDIT_ENTITIES, AUDIT_OPERATIONS } = await import("../../../src/common/services/audit.service.js");

const ctx = { useId: testId(1), ip: "::1", operationId: "op-1" };

describe("audit.service (DEC-007)", () => {
  it("rechaza el cliente global: la bitácora va en la transacción", async () => {
    await expect(writeAudit(prismaMock, { entity: AUDIT_ENTITIES.PROFILE, recordId: testId(1), operation: AUDIT_OPERATIONS.CREATE, ctx })).rejects.toThrow(/tx/);
  });

  it("rechaza entidades u operaciones no registradas", async () => {
    const tx = { ...prismaMock };
    await expect(writeAudit(tx, { entity: "OTRA", recordId: testId(1), operation: AUDIT_OPERATIONS.CREATE, ctx })).rejects.toThrow(/Entidad/);
    await expect(writeAudit(tx, { entity: AUDIT_ENTITIES.USER, recordId: testId(1), operation: "BORRAR", ctx })).rejects.toThrow(/Operación/);
  });

  it("escribe una fila por campo, con el mismo id de operación, y oculta los sensibles", async () => {
    const tx = { ...prismaMock };
    const changes = diffFields({ use_name: "A", use_password: "h1" }, { use_name: "B", use_password: "h2" }, ["use_name", "use_password"]);
    await writeAudit(tx, { entity: AUDIT_ENTITIES.USER, recordId: testId(5), operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
    const rows = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data;
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.aud_operation_id))).toEqual(new Set(["op-1"]));
    expect(rows.find((r) => r.aud_field === "use_password")).toMatchObject({ aud_old_value: "[oculto]", aud_new_value: "[oculto]" });
    expect(rows.find((r) => r.aud_field === "use_name")).toMatchObject({ aud_old_value: "A", aud_new_value: "B", aud_record_id: testId(5) });
    expect(rows.every((r) => isId(r.aud_id))).toBe(true);
    expect(new Set(rows.map((r) => r.aud_id)).size).toBe(rows.length);
  });

  it("diffFields solo compara los campos declarados", () => {
    expect(diffFields({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }, ["a", "b"])).toEqual([{ field: "b", oldValue: "2", newValue: "3" }]);
  });

  it("auditContext toma el autor de req.user, nunca del body (DEC-005)", () => {
    const result = auditContext({ user: { useId: testId(4) }, body: { useBy: 99, useId: testId(99) }, ip: "1.2.3.4" });
    expect(result).toMatchObject({ useId: testId(4), ip: "1.2.3.4" });
  });
});
