// Constantes contra migraciones y seed (TESTING_STANDARD, "Tests guardianes"): permisos, estados
// e índices UNIQUE declarados en database/ coinciden con lo que el código cree que existe.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { flattenPermissions } from "../../../src/common/constants/permissions.constants.js";
import { STATUS } from "../../../src/common/constants/status.constants.js";
import { mergeUniques, defineUniques } from "../../../src/common/constants/uniqueConstraints.constants.js";
import { UNIQUES } from "../../../src/modules/main.uniques.js";
import { SEED_PERMISSIONS, SEED_PAGES, assertSeedMatchesConstants } from "../../../prisma/seed.js";

const DATABASE = fileURLToPath(new URL("../../../../database", import.meta.url));
const MODULES = fileURLToPath(new URL("../../../src/modules", import.meta.url));
const MIGRATIONS = join(DATABASE, "migrations");
const sqlFiles = [join(DATABASE, "bdtemplate.sql"), ...readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).map((f) => join(MIGRATIONS, f))];
const allSql = sqlFiles.map((f) => readFileSync(f, "utf8")).join("\n");
// El aprovisionamiento crea esta tabla fuera de database/ (DEC-037).
const BOOTSTRAP_UNIQUES = ["uq_schema_migrations_name"];

describe("catálogos del código contra database/ y el seed", () => {
  it("cada permiso de las constantes está sembrado en una migración con el mismo per_key", () => {
    for (const { perId, perKey } of flattenPermissions()) {
      expect(allSql).toMatch(new RegExp(`\\(${perId}, \\d+, '${perKey.replaceAll(".", "\\.")}'`));
    }
  });

  it("seed.js declara los mismos permisos que las constantes", () => {
    expect(() => assertSeedMatchesConstants()).not.toThrow();
    expect(SEED_PERMISSIONS).toHaveLength(flattenPermissions().length);
  });

  it("las páginas del seed están en la migración", () => {
    for (const page of SEED_PAGES) expect(allSql).toContain(`(${page.pag_id}, ${page.pag_parent ?? "NULL"}, '${page.pag_name}'`);
  });

  it("los estados de las constantes coinciden con la migración", () => {
    for (const status of Object.values(STATUS)) expect(allSql).toContain(`(${status.id}, '${status.key}', '${status.name}')`);
  });

  it("todo índice UNIQUE de database/ tiene su mensaje declarado (DEC-036)", () => {
    const uniques = [...allSql.matchAll(/UNIQUE INDEX `(\w+)`/g)].map((m) => m[1]);
    const declared = new Set([...Object.keys(UNIQUES.messages), ...UNIQUES.internal]);
    expect(uniques.filter((name) => !declared.has(name))).toEqual([]);
    expect([...declared].filter((name) => !uniques.includes(name) && !BOOTSTRAP_UNIQUES.includes(name))).toEqual([]);
  });

  it("todo <módulo>.uniques.js está registrado en main.uniques.js", () => {
    const registry = readFileSync(join(MODULES, "main.uniques.js"), "utf8");
    const files = readdirSync(MODULES, { recursive: true }).filter((f) => f.endsWith(".uniques.js") && f !== "main.uniques.js");
    expect(files.length).toBeGreaterThan(0);
    const unregistered = files.map((f) => `./${f.replaceAll("\\", "/")}`).filter((path) => !registry.includes(`"${path}"`));
    expect(unregistered).toEqual([]);
  });

  it("un índice declarado en dos módulos detiene el arranque", () => {
    const a = defineUniques({ internal: ["uq_x"] });
    const b = defineUniques({ messages: { uq_x: "Duplicado." } });
    expect(() => mergeUniques(a, b)).toThrow("uq_x");
  });
});
