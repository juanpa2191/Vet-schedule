// Cliente HTTP mínimo para las pruebas de aislamiento: fetch global de Node, sin dependencias, con un
// tarro de cookies por usuario. Los tokens viajan solo en cookies httpOnly (ENDPOINT_STANDARD), así que
// cada cliente guarda las que el servidor le pone y las devuelve en cada petición, como un navegador.
import { randomUUID } from "node:crypto";

// Total de peticiones de la corrida: el límite general de /api es de 1000 cada 5 minutos por IP
// (rateLimit.middleware.js) y aquí todas salen de 127.0.0.1.
let requestCount = 0;
export const totalRequests = () => requestCount;

const parseSetCookie = (header) => {
  const [pair, ...attributes] = header.split(";");
  const index = pair.indexOf("=");
  const name = pair.slice(0, index).trim();
  const value = pair.slice(index + 1).trim();
  const expired =
    value === "" ||
    attributes.some((attr) => /^\s*max-age=0\s*$/i.test(attr)) ||
    attributes.some((attr) => {
      const match = /^\s*expires=(.*)$/i.exec(attr);
      return match && new Date(match[1]).getTime() <= Date.now();
    });
  return { name, value, expired };
};

/**
 * Cliente de un usuario. `request(method, path, { body, form, query, idempotencyKey })` devuelve
 * { status, body }; `path` es relativo a /api. `idempotencyKey: true` genera una clave nueva.
 */
export const createClient = (baseUrl, label = "cliente") => {
  const jar = new Map();

  const request = async (method, path, { body, form, query, idempotencyKey } = {}) => {
    const url = new URL(`/api${path}`, baseUrl);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (jar.size) headers.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey === true ? randomUUID() : idempotencyKey;

    requestCount += 1;
    // `form` (FormData): multipart para subir archivos; fetch arma el Content-Type con su boundary.
    const payload = form ?? (body === undefined ? undefined : JSON.stringify(body));
    const res = await fetch(url, { method, headers, body: payload });
    for (const header of res.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie.expired) jar.delete(cookie.name);
      else jar.set(cookie.name, cookie.value);
    }
    const type = res.headers.get("content-type") ?? "";
    const data = type.includes("application/json") ? await res.json() : { contentType: type, bytes: (await res.arrayBuffer()).byteLength };
    return { status: res.status, body: data };
  };

  return {
    label,
    baseUrl,
    request,
    get: (path, query) => request("GET", path, { query }),
    post: (path, body, options = {}) => request("POST", path, { body, ...options }),
    put: (path, body, options = {}) => request("PUT", path, { body, ...options }),
    /** Sube `file` ({ bytes, name, type }) en el campo `file` con los demás `fields` como texto. */
    upload: (method, path, fields, file, options = {}) => {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) if (value !== undefined && value !== null) form.append(name, String(value));
      if (file) form.append("file", new Blob([file.bytes], { type: file.type ?? "application/octet-stream" }), file.name);
      return request(method, path, { form, ...options });
    },
    login: (email, password) => request("POST", "/auth/login", { body: { email, password } }),
    hasSession: () => jar.size > 0,
  };
};

/** Mensaje de error legible: qué petición, qué respondió. */
export const describeResponse = (what, res) => `${what} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`;

/** Exige un código y devuelve el body; si no, falla con la respuesta completa. */
export const expectStatus = (res, statuses, what) => {
  const allowed = Array.isArray(statuses) ? statuses : [statuses];
  if (!allowed.includes(res.status)) {
    throw new Error(`Se esperaba ${allowed.join(" o ")}: ${describeResponse(what, res)}`);
  }
  return res.body;
};
