// Reglas puras de la fórmula médica, sin BD (ADR-0012): campos y sus columnas, ítems, qué falta para
// cerrar y qué cambió en una corrección.

/** Campos de la fórmula: nombre en la API, columna, tipo y tope de texto. */
export const PRESCRIPTION_FIELDS = Object.freeze([
  { field: "consultationId", column: "clr_id_consultation", type: "id", label: "La consulta de origen" },
  { field: "diagnosis", column: "prs_diagnosis", type: "text", max: 1000, label: "El diagnóstico" },
  { field: "notes", column: "prs_notes", type: "text", max: 2000, label: "Las observaciones" },
]);

/** Campos de cada medicamento. Medicamento, dosis, frecuencia y duración son obligatorios (ADR-0012). */
export const ITEM_FIELDS = Object.freeze([
  { field: "drug", column: "pri_drug", max: 150, required: true, label: "el medicamento" },
  { field: "presentation", column: "pri_presentation", max: 100, label: "la presentación" },
  { field: "dose", column: "pri_dose", max: 100, required: true, label: "la dosis" },
  { field: "route", column: "pri_route", max: 50, label: "la vía" },
  { field: "frequency", column: "pri_frequency", max: 100, required: true, label: "la frecuencia" },
  { field: "duration", column: "pri_duration", max: 100, required: true, label: "la duración" },
  { field: "quantity", column: "pri_quantity", type: "int", min: 1, max: 9999, label: "la cantidad" },
  { field: "instructions", column: "pri_instructions", max: 500, label: "las indicaciones" },
]);

export const MAX_ITEMS = 20;

/** Ítems de la API → filas (sin id ni fórmula), en el orden recibido desde 1. */
export const toItemRows = (items) =>
  (items ?? []).map((item, index) => ({
    pri_order: index + 1,
    ...Object.fromEntries(
      ITEM_FIELDS.map(({ field, column, type }) => {
        const value = item?.[field];
        if (value === undefined || value === null || String(value).trim() === "") return [column, null];
        return [column, type === "int" ? Number(value) : String(value).trim()];
      })
    ),
  }));

/** Una línea legible por ítem, para la bitácora y el resumen: "Amoxicilina 250 mg · 1 tableta · cada 12 horas · 7 días". */
export const itemLine = (row) =>
  [row.pri_drug, row.pri_presentation, row.pri_dose, row.pri_route, row.pri_frequency, row.pri_duration, row.pri_quantity ? `cantidad ${row.pri_quantity}` : null, row.pri_instructions]
    .filter(Boolean)
    .join(" · ");

/** Cambios en la lista de medicamentos, por posición ({ field: "medicamento.2", oldValue, newValue }). */
export const itemChanges = (before, after) => {
  const sorted = (rows) => [...(rows ?? [])].sort((a, b) => a.pri_order - b.pri_order);
  const oldRows = sorted(before);
  const newRows = sorted(after);
  const changes = [];
  for (let index = 0; index < Math.max(oldRows.length, newRows.length); index += 1) {
    const oldValue = oldRows[index] ? itemLine(oldRows[index]) : null;
    const newValue = newRows[index] ? itemLine(newRows[index]) : null;
    if (oldValue !== newValue) changes.push({ field: `medicamento.${index + 1}`, oldValue, newValue });
  }
  return changes;
};

/**
 * Para cerrar (ADR-0012, decisión 6): al menos un medicamento y la firma cargada del responsable (la
 * tarjeta profesional la exige la base, DOM-09). Devuelve el mensaje del impedimento, o null.
 */
export const closeProblem = ({ itemCount, hasSignature }) => {
  if (itemCount < 1) return "Para cerrar la fórmula falta al menos un medicamento.";
  if (!hasSignature) return "Para cerrar una fórmula necesitas tu firma cargada en tu usuario.";
  return null;
};
