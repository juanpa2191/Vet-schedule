// Reglas puras de la vacunación, sin BD (ADR-0011): campos y sus columnas, la próxima dosis sugerida
// y las fechas que se validan contra el día de atención.
import { addDaysToDateOnly } from "../../../common/utils/date.utils.js";

/** Campos de la vacunación: nombre en la API, columna, tipo y tope de texto. */
export const VACCINATION_FIELDS = Object.freeze([
  { field: "vaccineId", column: "vcn_id", type: "id", label: "La vacuna" },
  { field: "vaccineOther", column: "vac_vaccine_other", type: "text", max: 80, label: "El nombre de la vacuna" },
  { field: "lotId", column: "plt_id", type: "id", label: "El lote del inventario" },
  { field: "laboratory", column: "vac_laboratory", type: "text", max: 80, label: "El laboratorio" },
  { field: "lot", column: "vac_lot", type: "text", max: 40, label: "El lote" },
  { field: "lotExpiry", column: "vac_lot_expiry", type: "date", label: "El vencimiento del lote" },
  { field: "nextDoseDate", column: "vac_next_dose_date", type: "date", label: "La fecha de próxima dosis" },
  { field: "notes", column: "vac_notes", type: "text", max: 1000, label: "Las observaciones" },
]);

/**
 * Próxima dosis sugerida (ADR-0011, decisión 3): día de atención más los días de refuerzo de la
 * vacuna. Sin refuerzo definido no hay sugerencia. El veterinario puede cambiarla.
 */
export const suggestedNextDose = (attendedDay, boosterDays) => (boosterDays ? addDaysToDateOnly(attendedDay, boosterDays) : null);

/**
 * Fechas contra el día de atención en la hora de la clínica: el lote no puede estar vencido ese día
 * y la próxima dosis es posterior. Devuelve el mensaje del problema, o null. Fechas "AAAA-MM-DD".
 */
export const dateProblem = ({ lotExpiry, nextDoseDate }, attendedDay) => {
  if (lotExpiry && lotExpiry < attendedDay) return "El lote estaba vencido el día de la aplicación.";
  if (nextDoseDate && nextDoseDate <= attendedDay) return "La fecha de próxima dosis debe ser posterior a la aplicación.";
  return null;
};

/** La vacuna sirve para la especie de la mascota: es de cualquier especie o de la misma (ADR-0011, decisión 4). */
export const vaccineFitsSpecies = (vaccine, petSpeciesId) => !vaccine.spe_id || vaccine.spe_id === petSpeciesId;
