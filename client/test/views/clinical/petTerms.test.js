import { describe, expect, it } from 'vitest';
import { ageLabel, petRequest } from 'views/clinical/pets/petTerms';

describe('edad de la mascota (ADR-0008)', () => {
  it('se muestra en años y meses, con singular y plural', () => {
    expect(ageLabel({ years: 3, months: 2 })).toBe('3 años y 2 meses');
    expect(ageLabel({ years: 1, months: 0 })).toBe('1 año');
    expect(ageLabel({ years: 0, months: 1 })).toBe('1 mes');
    expect(ageLabel(null)).toBe('—');
  });
});

describe('lo que el formulario de mascota manda al servidor (DOM-07)', () => {
  const base = {
    ownId: 'o',
    name: 'Luna',
    speId: 's',
    breId: 'b',
    speciesOther: 'x',
    breedOther: 'y',
    birthDate: '2020-01-01',
    approxYears: 2,
    approxMonths: 3
  };

  it('especie escrita: sin especie ni raza del catálogo', () => {
    expect(petRequest({ ...base, speciesIsOther: true, breedIsOther: false, birthMode: 'none' })).toMatchObject({
      speId: null,
      speciesOther: 'x',
      breId: null,
      breedOther: 'y',
      birthDate: null,
      approxYears: null
    });
  });

  it('especie y raza del catálogo con fecha; o edad aproximada sin fecha', () => {
    expect(petRequest({ ...base, speciesIsOther: false, breedIsOther: false, birthMode: 'date' })).toMatchObject({
      speId: 's',
      speciesOther: null,
      breId: 'b',
      breedOther: null,
      birthDate: '2020-01-01',
      approxYears: null,
      approxMonths: null
    });
    expect(petRequest({ ...base, speciesIsOther: false, breedIsOther: true, birthMode: 'approx' })).toMatchObject({
      breId: null,
      breedOther: 'y',
      birthDate: null,
      approxYears: 2,
      approxMonths: 3
    });
  });
});
