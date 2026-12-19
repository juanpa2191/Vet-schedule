// Textos de la fórmula médica (ADR-0012). Los medicamentos van en texto libre en la v1.
export const PRESCRIPTION_FIELD_LABELS = {
  prs_number: 'Número de fórmula',
  clr_id_consultation: 'Consulta de origen',
  prs_diagnosis: 'Diagnóstico',
  prs_notes: 'Observaciones'
};

/** "medicamento.2" → "Medicamento 2". */
export const itemFieldLabel = (field) => (String(field).startsWith('medicamento.') ? `Medicamento ${field.split('.')[1]}` : null);

export const MAX_ITEMS = 20;

export const newItem = () => ({
  drug: '',
  presentation: '',
  dose: '',
  route: '',
  frequency: '',
  duration: '',
  quantity: null,
  instructions: ''
});

export const EMPTY_PRESCRIPTION = { consultationId: null, diagnosis: '', notes: '', items: [newItem()] };

/** Del detalle del servidor al formulario. */
export const prescriptionToForm = (prescription) => ({
  consultationId: prescription.consultationId ?? null,
  diagnosis: prescription.diagnosis ?? '',
  notes: prescription.notes ?? '',
  items: prescription.items.length
    ? prescription.items.map((item) => ({
        ...newItem(),
        ...Object.fromEntries(Object.entries(item).filter(([key, value]) => key !== 'order' && value !== null))
      }))
    : [newItem()]
});

/** Línea legible de un medicamento: "Amoxicilina 250 mg · 1 tableta · cada 12 horas · 7 días". */
export const itemText = (item) =>
  [item.drug, item.presentation, item.dose, item.route, item.frequency, item.duration, item.quantity ? `cantidad ${item.quantity}` : null]
    .filter(Boolean)
    .join(' · ');

/** El mensaje de error de una descarga: con responseType blob, el JSON del error llega como Blob. */
export const blobErrorMessage = async (err, fallback) => {
  const data = err?.response?.data;
  if (data && typeof data.text === 'function') {
    try {
      return JSON.parse(await data.text()).message || fallback;
    } catch {
      return fallback;
    }
  }
  return err?.response?.data?.message || fallback;
};
