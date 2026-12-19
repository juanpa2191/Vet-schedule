// Guardián del catálogo de reutilizables (engineering/REUSE_CATALOG.md): todo lo compartido que
// exporta el código está en el catálogo, y toda fila del catálogo nombra algo que existe. Así,
// antes de crear una función o un componente, el catálogo dice la verdad sobre lo que ya hay.
import { readFileSync, readdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CATALOG = readFileSync(join(ROOT, "engineering/REUSE_CATALOG.md"), "utf8");

// Carpetas cuyo contenido es compartido entre módulos.
const SHARED = [
  "server/src/common/constants",
  "server/src/common/middlewares",
  "server/src/common/services",
  "server/src/common/utils",
  "client/src/api/services",
  "client/src/hooks",
  "client/src/services",
  "client/src/ui-component",
  "client/src/utils",
];

// Infraestructura que ningún módulo usa directamente: no entra al catálogo.
const EXCLUDED = {
  "server/src/common/services/session.service.js": "sesiones: solo las usa modules/auth y authjwt (DEC-002)",
};

const listFiles = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true })
    .map((f) => `${dir}/${String(f).replaceAll("\\", "/")}`)
    .filter((f) => /\.(js|jsx)$/.test(f) && !(f in EXCLUDED));

/** Nombres exportados: los nombrados tal cual; el `export default` con el nombre del archivo. */
const exportedNames = (file) => {
  const source = readFileSync(join(ROOT, file), "utf8");
  const named = [...source.matchAll(/^export (?:async )?(?:const|function|class|let) (\w+)/gm)].map((m) => m[1]);
  const hasDefault = /^export default /m.test(source);
  return hasDefault ? [...named, basename(file, extname(file))] : named;
};

const exported = new Map();
for (const dir of SHARED) for (const file of listFiles(dir)) for (const name of exportedNames(file)) exported.set(name, file);

/** Primera celda de cada fila de tabla en las secciones de disponibles (Servidor y Cliente). */
const catalogedNames = () => {
  const available = CATALOG.slice(CATALOG.indexOf("## Servidor"), CATALOG.indexOf("## Pendientes"));
  return available
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .flatMap((line) => [...line.split("|")[1].matchAll(/`(\w+)`/g)].map((m) => m[1]));
};

describe("catálogo de reutilizables (REUSE_CATALOG)", () => {
  it("todo lo exportado en las carpetas compartidas está en el catálogo", () => {
    const listed = new Set(catalogedNames());
    const missing = [...exported].filter(([name]) => !listed.has(name)).map(([name, file]) => `${name} (${file})`);
    expect(missing).toEqual([]);
  });

  it("toda fila del catálogo nombra algo que existe", () => {
    const stale = catalogedNames().filter((name) => !exported.has(name));
    expect(stale).toEqual([]);
  });

  it("cada exclusión tiene su motivo y su archivo existe", () => {
    for (const [file, reason] of Object.entries(EXCLUDED)) {
      expect(reason.length).toBeGreaterThan(10);
      expect(() => readFileSync(join(ROOT, file))).not.toThrow();
    }
  });
});

// Patrones de nombre de lo compartido (REUSE_CATALOG, "Nombres"). Solo lo que se puede comprobar sin
// interpretar la intención: el resto de la tabla se revisa al planificar.
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/;
const HOOK = /^use[A-Z][A-Za-z0-9]*$/;
const FORMATTER = /^f[A-Z][A-Za-z0-9]*$/;
const VALIDATION_RULE = /(Rule|Rules)$/;
const PREDICATE = /^(is|has)[A-Z]/;
// Reglas de validación anteriores al patrón <qué>Rule: se conservan, no son modelo (REUSE_CATALOG).
const LEGACY_VALIDATION_NAMES = ["requiredText", "optionalText", "requiredId", "queryId", "saveId"];
const SERVER_LAYER_SUFFIX = {
  "server/src/common/utils": ".utils.js",
  "server/src/common/services": ".service.js",
  "server/src/common/middlewares": ".middleware.js",
  "server/src/common/constants": ".constants.js",
};

const namedExports = (file) =>
  [...readFileSync(join(ROOT, file), "utf8").matchAll(/^export (?:async )?(?:const|function|class|let) (\w+)/gm)].map((m) => m[1]);

describe("nombres de lo compartido (REUSE_CATALOG, \"Nombres\")", () => {
  it("cada hook vive en hooks/use<Algo>.js y exporta por defecto un hook con ese nombre", () => {
    const wrong = listFiles("client/src/hooks").filter((file) => {
      const name = basename(file, extname(file));
      const source = readFileSync(join(ROOT, file), "utf8");
      return !HOOK.test(name) || !new RegExp(`^export default function ${name}\\(`, "m").test(source);
    });
    expect(wrong).toEqual([]);
  });

  it("cada componente compartido es un .jsx en PascalCase que exporta por defecto su mismo nombre", () => {
    const wrong = listFiles("client/src/ui-component")
      .filter((file) => file.endsWith(".jsx"))
      .filter((file) => {
        const name = basename(file, ".jsx");
        const source = readFileSync(join(ROOT, file), "utf8");
        const exportsSameName = new RegExp(`^export default (function ${name}\\(|${name};)`, "m").test(source);
        return !PASCAL_CASE.test(name) || !exportsSameName;
      });
    expect(wrong).toEqual([]);
  });

  it("los formateadores del cliente viven en utils/format<Tema>.js y se llaman f<Qué>", () => {
    const wrong = listFiles("client/src/utils")
      .filter((file) => /^format[A-Z]/.test(basename(file)))
      .flatMap((file) => namedExports(file).filter((name) => !FORMATTER.test(name)).map((name) => `${name} (${file})`));
    expect(wrong).toEqual([]);
  });

  it("las reglas de validación del servidor terminan en Rule/Rules (salvo las heredadas y las preguntas is/has)", () => {
    const wrong = namedExports("server/src/common/utils/validation.utils.js").filter(
      (name) => !VALIDATION_RULE.test(name) && !PREDICATE.test(name) && !LEGACY_VALIDATION_NAMES.includes(name)
    );
    expect(wrong).toEqual([]);
  });

  it("las excepciones heredadas siguen existiendo (si se retira una, se quita de la lista)", () => {
    const exportedRules = namedExports("server/src/common/utils/validation.utils.js");
    expect(LEGACY_VALIDATION_NAMES.filter((name) => !exportedRules.includes(name))).toEqual([]);
  });

  it("cada archivo compartido del servidor lleva el sufijo de su capa", () => {
    const wrong = Object.entries(SERVER_LAYER_SUFFIX).flatMap(([dir, suffix]) =>
      readdirSync(join(ROOT, dir))
        .filter((file) => file.endsWith(".js") && !file.endsWith(suffix))
        .map((file) => `${dir}/${file} (esperado *${suffix})`)
    );
    expect(wrong).toEqual([]);
  });
});
