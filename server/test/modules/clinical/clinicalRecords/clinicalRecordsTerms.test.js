import { allowedActions, assertStateAllows, assertTransition, closeBlocker, historyRow, isValidReason } from "../../../../src/modules/clinical/clinicalRecords/clinicalRecordsTerms.js";

const VET = "vet-1";
const record = (state, vet = VET) => ({ clr_state: state, use_id_vet: vet });
const ctx = { useId: VET, operationId: "op-1" };

describe("máquina de estados de la historia clínica (ADR-0009)", () => {
  it("declara solo las transiciones del ADR; VOIDED es terminal", () => {
    expect(assertTransition("create", null).to).toBe("OPEN");
    expect(assertTransition("close", "OPEN").to).toBe("CLOSED");
    expect(assertTransition("correct", "CLOSED").to).toBe("CLOSED");
    expect(assertTransition("void", "OPEN").to).toBe("VOIDED");
    expect(assertTransition("void", "CLOSED").to).toBe("VOIDED");
    for (const [name, from] of [["close", "CLOSED"], ["correct", "OPEN"], ["void", "VOIDED"], ["close", "VOIDED"], ["reopen", "CLOSED"]]) {
      expect(() => assertTransition(name, from)).toThrow(expect.objectContaining({ statusCode: 409 }));
    }
  });

  it("editar libremente solo en elaboración (DOM-02)", () => {
    expect(() => assertStateAllows("edit", "OPEN")).not.toThrow();
    expect(() => assertStateAllows("edit", "CLOSED")).toThrow("No se puede editar un registro cerrado.");
  });

  it("el motivo va de 10 a 500 caracteres sin contar los espacios de los extremos", () => {
    expect(isValidReason("Mascota equivocada")).toBe(true);
    expect(isValidReason("   corto    ")).toBe(false);
    expect(isValidReason("x".repeat(501))).toBe(false);
    expect(isValidReason(null)).toBe(false);
  });

  it("DOM-09: cierra el veterinario responsable con tarjeta profesional", () => {
    expect(closeBlocker(record("OPEN"), { useId: VET, professionalCard: "TP-123" })).toBeNull();
    expect(closeBlocker(record("OPEN"), { useId: "otro", professionalCard: "TP-9" })).toMatch(/veterinario responsable/);
    expect(closeBlocker(record("OPEN"), { useId: VET, professionalCard: null })).toMatch(/tarjeta profesional/);
  });

  it("el historial usa la misma tabla: motivo solo donde se exige, e id de operación de la bitácora", () => {
    expect(historyRow("void", "CLOSED", ctx, "  Registro duplicado  ")).toEqual({
      crh_action: "VOID",
      crh_state_from: "CLOSED",
      crh_state_to: "VOIDED",
      crh_reason: "Registro duplicado",
      crh_operation_id: "op-1",
      crh_create_by: VET,
    });
    expect(historyRow("close", "OPEN", ctx, "ignorado").crh_reason).toBeNull();
    expect(() => historyRow("void", "VOIDED", ctx, "Otra vez anulado")).toThrow();
  });

  it("las acciones posibles dependen del estado y de quién consulta", () => {
    const signer = { useId: VET, professionalCard: "TP-1" };
    expect(allowedActions(record("OPEN"), signer)).toEqual(["edit", "close", "void"]);
    expect(allowedActions(record("OPEN"), { useId: "aux", professionalCard: null })).toEqual(["void"]);
    expect(allowedActions(record("CLOSED"), signer)).toEqual(["correct", "void"]);
    expect(allowedActions(record("VOIDED"), signer)).toEqual([]);
  });
});

describe("ayudas de los subtipos", () => {
  it("columnChanges compara texto, ids y fechas como texto", async () => {
    const { columnChanges } = await import("../../../../src/modules/clinical/clinicalRecords/clinicalRecordsTerms.js");
    const fields = [
      { column: "a", type: "text" },
      { column: "d", type: "date" },
    ];
    expect(columnChanges(fields, { a: "x", d: new Date("2026-12-10T00:00:00Z") }, { a: "x", d: new Date("2026-12-11T00:00:00Z") })).toEqual([
      { field: "d", oldValue: "2026-12-10", newValue: "2026-12-11" },
    ]);
    expect(columnChanges(fields, null, { a: "", d: null })).toEqual([]);
  });
});
