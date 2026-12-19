// Guardián del alcance de clínica (ADR-0005, decisión 2): todo service del área clinical filtra por la
// clínica de la sesión (cli_id). Una consulta sin alcance mostraría datos de otra clínica.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CLINICAL = fileURLToPath(new URL("../../../src/modules/clinical", import.meta.url));

const services = existsSync(CLINICAL)
  ? readdirSync(CLINICAL, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".service.js"))
  : [];

describe("alcance de clínica en el área clinical (ADR-0005)", () => {
  it("todo service del área usa cli_id y la clínica de la sesión (ctx.cliId)", () => {
    const missing = services.filter((file) => {
      const source = readFileSync(join(CLINICAL, file), "utf8");
      return !source.includes("cli_id") || !source.includes("cliId");
    });
    expect(missing).toEqual([]);
  });

  it("ningún service del área toma cliId del body, la query o los params", () => {
    const offenders = services.filter((file) => /req\.(body|query|params)\.cliId/.test(readFileSync(join(CLINICAL, file), "utf8")));
    expect(offenders).toEqual([]);
  });
});
