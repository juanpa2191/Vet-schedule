// Ids de prueba con forma de UUID v7 (ADR-0014): testId(1) → "00000000-0000-7000-8000-000000000001".
// El número dice qué registro es; el orden de los números es el orden del texto.
export const testId = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
