import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";
import { fileURLToPath } from "url";

// Regla de revisión de DEC-024: impide reintroducir
// aritmética en punto flotante sobre importes, porcentajes o saldos. Falla
// con el archivo y la línea. Si un caso es legítimo (no financiero), se
// renombra la variable o se agrega a ALLOWED con su motivo.

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));
const MONEY_UTILS = "common/utils/money.utils.js";

// Usos legítimos: no son dinero. Archivo → motivo.
const ALLOWED = {
  // "ruta/relativa/a/src.js": "motivo: por qué ese Number o Math no es dinero (por ejemplo, un indicador de días)",
  "common/utils/pagination.utils.js": "`total` es un conteo de filas y `totalPages` un número de páginas: no son dinero (DEC-013)",
  "bootstrap/dbProvision.js": "`total` es un COUNT(*) de tablas de information_schema: no es dinero (DEC-037)",
};

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".js") ? [path] : [];
  });

const lines = files(SRC).flatMap((path) => {
  const file = relative(SRC, path).replaceAll("\\", "/");
  return readFileSync(path, "utf8")
    .split("\n")
    .map((text, i) => ({ file, line: i + 1, text }));
});

// Nombres de importes, porcentajes y saldos. Ajustar al vocabulario del dominio
// (columnas y variables que guardan dinero o porcentajes).
const FINANCIAL = /(_cost|_value|_amount|_pct\b|Pct\b|percent|Percent|amount|Amount|price|Price|total|Total|balance|Balance)/;

const offenders = (predicate) => lines.filter(predicate).map(({ file, line, text }) => `${file}:${line}  ${text.trim()}`);

describe("sin punto flotante en el cálculo (DEC-024)", () => {
  it("nadie usa parseFloat", () => {
    expect(offenders(({ text }) => /parseFloat\s*\(/.test(text) && !/^\s*(\/\/|\*)/.test(text))).toEqual([]);
  });

  it("ningún Decimal se convierte a número (toNumber)", () => {
    expect(offenders(({ text }) => /\.toNumber\s*\(/.test(text))).toEqual([]);
  });

  it("el redondeo vive solo en money.utils.js (regla única)", () => {
    expect(offenders(({ file, text }) => file !== MONEY_UTILS && /toDecimalPlaces\s*\(|ROUND_HALF/.test(text))).toEqual([]);
  });

  it("ningún importe, porcentaje ni saldo pasa por Number o Math", () => {
    expect(
      offenders(({ file, text }) =>
        !ALLOWED[file] && /\b(Number|Math\.\w+)\s*\(/.test(text) && FINANCIAL.test(text.slice(text.search(/\b(Number|Math\.\w+)\s*\(/))))
    ).toEqual([]);
  });
});
