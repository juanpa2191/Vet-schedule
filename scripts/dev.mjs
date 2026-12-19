// `npm run dev` en la raíz: arranca server/ y client/ juntos, con la salida de cada uno marcada.
// `npm run qa`: lo mismo contra una BD y puertos aparte, para pruebas funcionales sin tocar los datos
// de desarrollo (AGENT_ORCHESTRATION, "Entorno de pruebas funcionales").
// Sin dependencias. Ctrl+C detiene los dos.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const QA = process.argv.includes("--qa");
const QA_PORTS = { server: 4001, client: 3001 };
const COLORS = { server: "\x1b[36m", client: "\x1b[35m" };
const RESET = "\x1b[0m";

// server/.env se lee solo para derivar la BD de QA; el servidor lo carga por su cuenta y las
// variables del proceso tienen prioridad sobre el archivo (dotenv no las pisa).
const qaEnvironment = () => {
  const envPath = new URL("../server/.env", import.meta.url);
  if (!existsSync(envPath)) {
    console.error("No existe server/.env: corre `npm run dev` una vez para crearlo y configurar DATABASE_URL.");
    process.exit(1);
  }
  const line = readFileSync(envPath, "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
  const url = new URL(line.slice("DATABASE_URL=".length).trim());
  const database = url.pathname.replace(/^\//, "");
  url.pathname = `/${database.replace(/_qa$/, "")}_qa`;
  return {
    database: url.pathname.slice(1),
    server: {
      DATABASE_URL: url.toString(),
      PORT: String(QA_PORTS.server),
      CORS_ORIGINS: `http://localhost:${QA_PORTS.client}`,
      NODE_ENV: "development",
    },
    client: { VITE_API_PROXY: `http://localhost:${QA_PORTS.server}` },
  };
};

const qa = QA ? qaEnvironment() : null;
const COMMANDS = QA
  ? { server: "node server.js", client: `npx vite --port ${QA_PORTS.client} --strictPort` }
  : { server: "npm run dev", client: "npm run dev" };

const run = (name) => {
  // Un solo comando como texto: con shell, Node no acepta argumentos sueltos sin escapar (DEP0190).
  const child = spawn(COMMANDS[name], {
    cwd: new URL(`../${name}/`, import.meta.url),
    shell: true,
    env: { ...process.env, ...(qa?.[name] ?? {}) },
  });
  const prefix = `${COLORS[name]}[${QA ? `${name}:qa` : name}]${RESET} `;
  const pipe = (stream, out) => {
    let buffer = "";
    stream.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) out.write(`${prefix}${line}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code) => {
    console.log(`${prefix}terminó (código ${code}).`);
    shutdown(code ?? 0);
  });
  return child;
};

if (qa) {
  console.log(
    `Entorno de QA: BD ${qa.database} · API http://localhost:${QA_PORTS.server}/api · cliente http://localhost:${QA_PORTS.client}\n` +
      "Usuario: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD de server/.env."
  );
}

const children = [run("server"), run("client")];
let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill();
  setTimeout(() => process.exit(code), 300);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
