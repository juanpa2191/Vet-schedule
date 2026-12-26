// Guardián del alcance de clínica (ADR-0015, decisión 3; reemplaza al guardián de ADR-0005). La
// extensión de Prisma pone la clínica en cada consulta; estas reglas evitan que algo la salte.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { CLINIC_SCOPED_MODELS } from "../../../src/common/services/clinicScope.service.js";

const SERVER = fileURLToPath(new URL("../../../", import.meta.url));
const MODULES = join(SERVER, "src/modules");
const sourceFiles = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .map(String)
        .filter((file) => file.endsWith(".js"))
        .map((file) => join(dir, file))
    : [];
const rel = (file) => relative(SERVER, file).replaceAll("\\", "/");
const read = (file) => readFileSync(file, "utf8");

const ALL_SOURCES = [...sourceFiles(join(SERVER, "src")), join(SERVER, "prisma/seed.js"), ...sourceFiles(join(SERVER, "scripts"))];

describe("alcance de clínica central (ADR-0015)", () => {
  it("todo modelo con columna cli_id en schema.prisma está en CLINIC_SCOPED_MODELS, y nada más", () => {
    const schema = read(join(SERVER, "prisma/schema.prisma"));
    // Bloques "model X {" hasta el siguiente: basta con buscar la columna cli_id en cada uno.
    const withClinic = schema
      .split(/^model /m)
      .slice(1)
      .filter((block) => /^ {2}cli_id /m.test(block))
      .map((block) => block.slice(0, block.indexOf(" ")))
      .sort();
    expect([...CLINIC_SCOPED_MODELS].sort()).toEqual(withClinic);
  });

  it("runWithoutClinicScope solo en el área platform, el login, el arranque, las tareas programadas y el webhook de WhatsApp", () => {
    // src/cron/: un job sin petición lista las clínicas y trabaja dentro de runInClinicScope de cada una.
    // El webhook de WhatsApp (ADR-0023) busca la clínica por el id del número y sigue en su alcance.
    const allowed = (file) =>
      file.startsWith("src/modules/platform/") ||
      file.startsWith("src/cron/") ||
      ["src/modules/auth/auth.service.js", "prisma/seed.js", "src/common/services/clinicScope.service.js", "src/modules/app/whatsappWebhook/whatsappWebhook.service.js"].includes(file);
    const offenders = ALL_SOURCES.map(rel).filter((file) => !allowed(file) && read(join(SERVER, file)).includes("runWithoutClinicScope"));
    expect(offenders).toEqual([]);
  });

  it("ningún módulo usa consultas en crudo, que saltarían la extensión", () => {
    // auth: el tema del usuario por el id de la sesión; health: SELECT 1.
    const allowed = ["src/modules/auth/auth.service.js", "src/modules/app/health/health.controller.js"];
    const offenders = sourceFiles(MODULES)
      .map(rel)
      .filter((file) => !allowed.includes(file) && /\$(queryRaw|executeRaw)/.test(read(join(SERVER, file))));
    expect(offenders).toEqual([]);
  });

  it("ningún módulo toma cliId del body, la query o los params", () => {
    const offenders = sourceFiles(MODULES)
      .map(rel)
      .filter((file) => /req\.(body|query|params)\.cliId/.test(read(join(SERVER, file))) && !file.startsWith("src/modules/platform/"));
    expect(offenders).toEqual([]);
  });

  it("todo service del área clinical usa además el filtro explícito (segunda barrera, ADR-0005)", () => {
    const missing = sourceFiles(join(MODULES, "clinical"))
      .filter((file) => file.endsWith(".service.js"))
      .filter((file) => !read(file).includes("cli_id") || !read(file).includes("cliId"))
      .map(rel);
    expect(missing).toEqual([]);
  });
});
