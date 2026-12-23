// Textos de la vacunación (ADR-0011). Las reglas (vacuna de la especie, lote vencido, próxima dosis)
// las valida el servidor.
export const VACCINATION_FIELD_LABELS = {
  vcn_id: 'Vacuna del catálogo',
  vac_vaccine_other: 'Vacuna (escrita)',
  vac_laboratory: 'Laboratorio',
  vac_lot: 'Lote',
  vac_lot_expiry: 'Vencimiento del lote',
  plt_id: 'Lote del inventario',
  vac_next_dose_date: 'Próxima dosis',
  vac_notes: 'Observaciones'
};

export const EMPTY_VACCINATION = {
  vaccineMode: 'catalog',
  vaccineId: null,
  vaccineOther: '',
  laboratory: '',
  lot: '',
  lotExpiry: null,
  lotId: null,
  nextDoseDate: null,
  notes: ''
};

/** Del detalle del servidor al formulario. */
export const vaccinationToForm = (vaccination) => ({
  ...EMPTY_VACCINATION,
  vaccineMode: vaccination.vaccineId ? 'catalog' : 'other',
  vaccineId: vaccination.vaccineId ?? null,
  vaccineOther: vaccination.vaccineOther ?? '',
  laboratory: vaccination.laboratory ?? '',
  lot: vaccination.lot ?? '',
  lotExpiry: vaccination.lotExpiry ?? null,
  lotId: vaccination.lotId ?? null,
  nextDoseDate: vaccination.nextDoseDate ?? null,
  notes: vaccination.notes ?? ''
});

/** Del formulario a la API: solo una de las dos formas de nombrar la vacuna. */
export const formToVaccination = ({ vaccineMode, vaccineId, vaccineOther, lotId, ...rest }) => ({
  ...rest,
  lotId: vaccineMode === 'catalog' ? (lotId ?? null) : null,
  vaccineId: vaccineMode === 'catalog' ? vaccineId : null,
  vaccineOther: vaccineMode === 'other' ? vaccineOther.trim() : null
});
