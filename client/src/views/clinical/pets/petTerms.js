// Textos de los valores fijos de la mascota (ADR-0008). Los códigos los valida el servidor.
export const SEX_OPTIONS = [
  { value: 'F', label: 'Hembra' },
  { value: 'M', label: 'Macho' },
  { value: 'UNKNOWN', label: 'Sin dato' }
];

export const REPRODUCTIVE_OPTIONS = [
  { value: 'INTACT', label: 'Entero' },
  { value: 'NEUTERED', label: 'Esterilizado' },
  { value: 'UNKNOWN', label: 'Sin dato' }
];

export const BIRTH_MODE_OPTIONS = [
  { value: 'date', label: 'Sé la fecha' },
  { value: 'approx', label: 'Edad aproximada' },
  { value: 'none', label: 'No se sabe' }
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "3 años y 2 meses", "5 meses"; la edad la calcula el servidor. */
export const ageLabel = (age) => {
  if (!age) return '—';
  if (age.years === 0) return plural(age.months, 'mes', 'meses');
  return age.months ? `${plural(age.years, 'año', 'años')} y ${plural(age.months, 'mes', 'meses')}` : plural(age.years, 'año', 'años');
};

export const optionLabel = (options, value) => options.find((option) => option.value === value)?.label ?? '—';

/** Lo que recibe el servidor: una sola fuente para especie, raza y nacimiento. */
export const petRequest = ({ speciesIsOther, breedIsOther, birthMode, ...values }) => ({
  ...values,
  speId: speciesIsOther ? null : values.speId,
  speciesOther: speciesIsOther ? values.speciesOther : null,
  breId: speciesIsOther || breedIsOther ? null : values.breId,
  breedOther: speciesIsOther || breedIsOther ? values.breedOther || null : null,
  birthDate: birthMode === 'date' ? values.birthDate : null,
  approxYears: birthMode === 'approx' ? (values.approxYears ?? 0) : null,
  approxMonths: birthMode === 'approx' ? (values.approxMonths ?? 0) : null
});
