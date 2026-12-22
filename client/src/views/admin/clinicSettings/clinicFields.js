// Campos de los datos de una clínica (ADR-0005, decisión 1): los mismos en "Datos de la clínica" y en
// las clínicas de la plataforma (ADR-0015), que validan con las mismas reglas del servidor.
export const CLINIC_EMPTY = Object.freeze({ name: '', taxId: '', address: '', city: '', phone: '', email: '', timezone: 'America/Bogota' });

const HALF = { xs: 12, sm: 6 };

export const CLINIC_TIMEZONES = ['America/Bogota', 'America/Lima', 'America/Guayaquil', 'America/Panama', 'America/Caracas', 'America/Mexico_City', 'UTC'];

export const CLINIC_FIELDS = [
  { name: 'name', label: 'Nombre de la clínica', rules: { required: 'El nombre es requerido.', maxLength: { value: 150, message: 'Máximo 150 caracteres.' } } },
  {
    name: 'taxId',
    label: 'NIT',
    grid: HALF,
    helperText: 'Con el dígito de verificación: 900123456-8',
    rules: {
      required: 'El NIT es requerido.',
      pattern: { value: /^\d{6,15}-\d$/, message: 'Usa el formato 900123456-8.' }
    }
  },
  { name: 'phone', label: 'Teléfono', grid: HALF, rules: { required: 'El teléfono es requerido.', maxLength: { value: 30, message: 'Máximo 30 caracteres.' } } },
  { name: 'address', label: 'Dirección', rules: { required: 'La dirección es requerida.', maxLength: { value: 200, message: 'Máximo 200 caracteres.' } } },
  { name: 'city', label: 'Ciudad', grid: HALF, rules: { required: 'La ciudad es requerida.', maxLength: { value: 100, message: 'Máximo 100 caracteres.' } } },
  {
    name: 'email',
    label: 'Correo (opcional)',
    type: 'email',
    grid: HALF,
    rules: { validate: (value) => !value || /^[^\s@]+@[^\s@]+$/.test(value) || 'Correo inválido.' }
  },
  {
    name: 'timezone',
    label: 'Zona horaria',
    type: 'select',
    grid: HALF,
    options: CLINIC_TIMEZONES.map((zone) => ({ value: zone, label: zone })),
    helperText: 'Con ella se muestran las fechas y se decide qué es "hoy" en la agenda.',
    rules: { required: 'La zona horaria es requerida.' }
  }
];
