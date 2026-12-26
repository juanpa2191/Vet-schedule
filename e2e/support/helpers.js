// Utilidades del recorrido: estado compartido entre archivos, inicio de sesión, capturas y los
// campos de la app que no son un input simple (selector con buscador, fechas de MUI X, acciones por fila).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { isColombianHoliday } from '../../server/src/common/utils/colombianHolidays.utils.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_FILE = path.join(ROOT, '.state', 'run.json');
const SHOTS_DIR = path.join(ROOT, 'screenshots');

// ---------------------------------------------------------------------------------------------
// Usuarios sembrados (las mismas variables que usa el seed del servidor: SEED_ADMIN_*, SEED_PLATFORM_*).
// ---------------------------------------------------------------------------------------------
const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name} (la misma que usa el seed del servidor).`);
  return value;
};

export const platformUser = () => ({ email: required('SEED_PLATFORM_EMAIL'), password: required('SEED_PLATFORM_PASSWORD') });
export const seedAdminUser = () => ({ email: required('SEED_ADMIN_EMAIL'), password: required('SEED_ADMIN_PASSWORD') });

// Contraseñas que el recorrido pone a los usuarios que crea. Solo existen en la BD de prueba.
export const NEW_PASSWORD = 'Recorrido2026e2e';
export const VET_PASSWORD = 'Veterinario2026e2e';

// ---------------------------------------------------------------------------------------------
// Estado compartido entre archivos (corren en orden y en un solo worker).
// ---------------------------------------------------------------------------------------------
export const readState = () => {
  if (!fs.existsSync(STATE_FILE)) {
    throw new Error('No está el estado del recorrido (.state/run.json): corre primero 01-platform.spec.js.');
  }
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
};

export const writeState = (patch) => {
  const current = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
  const next = { ...current, ...patch };
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
  return next;
};

export const resetState = (initial) => {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2));
  return initial;
};

// ---------------------------------------------------------------------------------------------
// Capturas de pantalla completas, con nombre descriptivo, en screenshots/ (van al artefacto del CI).
// ---------------------------------------------------------------------------------------------
export const shot = async (page, name) => {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  // Deja terminar las animaciones de MUI (diálogos, avisos) antes de la foto.
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`), fullPage: true });
};

// ---------------------------------------------------------------------------------------------
// Datos únicos por corrida (se puede correr varias veces contra la misma BD).
// ---------------------------------------------------------------------------------------------
const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/** NIT colombiano con su dígito de verificación (el servidor lo valida). */
export const nit = (number) => {
  const digits = String(number).split('').reverse();
  const sum = digits.reduce((total, digit, index) => total + Number(digit) * NIT_WEIGHTS[index], 0);
  const remainder = sum % 11;
  return `${number}-${remainder > 1 ? 11 - remainder : remainder}`;
};

const bogotaParts = (offsetDays) => {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' })
    .formatToParts(date)
    .reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
};

/** Fecha de Bogotá dentro de `offsetDays` días, como "dd/mm/aaaa" (lo que se escribe en los campos de fecha). */
export const bogotaDate = (offsetDays = 0) => {
  const { day, month, year } = bogotaParts(offsetDays);
  return `${day}/${month}/${year}`;
};

/**
 * Días desde hoy hasta el `nth` día hábil (lunes a viernes, sin festivos de Colombia) en Bogotá: la agenda
 * solo acepta citas dentro del horario de atención (ADR-0019), que por defecto es de lunes a viernes de
 * 8:00 a 18:00 y el sábado de 8:00 a 12:00. Los festivos salen de la misma función del servidor.
 */
export const businessDayOffset = (nth = 1) => {
  let found = 0;
  for (let offset = 1; offset < 60; offset += 1) {
    const { day, month, year } = bogotaParts(offset);
    const iso = `${year}-${month}-${day}`;
    const weekday = new Date(`${iso}T12:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !isColombianHoliday(iso)) {
      found += 1;
      if (found === nth) return offset;
    }
  }
  throw new Error('No se encontró un día hábil en los próximos 60 días.');
};

/** Días desde hoy hasta el próximo día de la semana `weekday` (0 = domingo … 6 = sábado) en Bogotá. */
export const nextWeekdayOffset = (weekday) => {
  for (let offset = 1; offset <= 7; offset += 1) {
    const { day, month, year } = bogotaParts(offset);
    if (new Date(`${year}-${month}-${day}T12:00:00Z`).getUTCDay() === weekday) return offset;
  }
  throw new Error('Día de la semana no válido.');
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** La misma fecha como la muestra la app (fDateTime de utils/formatDate.js): "24 dic 2026". */
export const bogotaLabel = (offsetDays = 0) => {
  const { day, month, year } = bogotaParts(offsetDays);
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
};

// ---------------------------------------------------------------------------------------------
// Diagnóstico: toda respuesta de error de la API queda en el log del test (y del CI), con su mensaje.
// ---------------------------------------------------------------------------------------------
export const watchApi = (page) => {
  page.on('response', async (response) => {
    const url = new URL(response.url());
    // Margen del límite de intentos por IP (encabezado RateLimit de express-rate-limit).
    if (url.pathname === '/api/auth/login') console.log(`[límite] login → ${response.status()} · ${response.headers().ratelimit ?? 's/d'}`);
    if (!url.pathname.startsWith('/api/') || response.status() < 400) return;
    // Sin sesión al abrir /login es lo normal.
    if (response.status() === 401 && /verify_token|get_catalog|refresh/.test(url.pathname)) return;
    let message = '';
    try {
      message = (await response.json())?.message ?? '';
    } catch {
      message = '(sin cuerpo JSON)';
    }
    console.log(`[api] ${response.request().method()} ${url.pathname} → ${response.status()} ${message}`);
  });
  page.on('pageerror', (error) => console.log(`[página] ${error.message}`));
};

// ---------------------------------------------------------------------------------------------
// Sesión.
// ---------------------------------------------------------------------------------------------
export const login = async (page, { email, password }) => {
  if (!page.__watched) {
    watchApi(page);
    page.__watched = true;
  }
  // Después de cerrar sesión la app ya está en /login: no se recarga. Cada carga de la app sin sesión
  // hace un refresh que responde 401 y cuenta en el límite de intentos por IP (authRateLimit).
  if (new URL(page.url(), 'http://x').pathname !== '/login') await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await field(page, 'Correo').fill(email);
  await field(page, 'Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  // Con la contraseña temporal, el diálogo obligatorio tapa el encabezado (queda oculto para el
  // lector de pantalla): basta con salir de /login.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  await expect(page.locator('header').first()).toBeVisible();
};

export const logout = async (page) => {
  await page.getByRole('button', { name: 'Cuenta' }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
};

/** Abre una pantalla por su URL (la misma de tbl_pages) y espera su título. */
export const openPage = async (page, url, title) => {
  await page.goto(url);
  await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
};

// ---------------------------------------------------------------------------------------------
// Diálogos, filas y campos.
// ---------------------------------------------------------------------------------------------

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Campo por su etiqueta exacta. Un campo obligatorio de MUI agrega " *" a la etiqueta (oculto para el
 * lector de pantalla, pero parte del texto del label): se acepta con o sin él.
 */
export const field = (scope, label) => scope.getByLabel(new RegExp(`^${escapeRegExp(label)}(\\s*\\*)?$`));

/** El diálogo abierto con ese título (texto o expresión regular). */
export const dialog = (page, title) => page.getByRole('dialog', { name: title });

/** Avisos (react-toastify): espera el texto del aviso de éxito o error. */
export const expectToast = async (page, text) => {
  await expect(page.locator('.Toastify').getByText(text).first()).toBeVisible();
};

/** Fila de un listado que contiene el texto. */
export const row = (page, text) => page.getByRole('row').filter({ hasText: text });

/**
 * Acción de una fila: hasta dos acciones se ven como botones con su nombre; desde tres, en el menú
 * "Acciones" (TableActions).
 */
export const rowAction = async (page, rowLocator, label) => {
  // Primero que la fila exista (el listado carga después de abrir la pantalla).
  await expect(rowLocator).toBeVisible();
  const direct = rowLocator.getByRole('button', { name: label, exact: true });
  if (await direct.count()) {
    await direct.click();
    return;
  }
  await rowLocator.getByRole('button', { name: 'Acciones' }).click();
  await page.getByRole('menuitem', { name: label, exact: true }).click();
};

/** Botón del diálogo de confirmación (ConfirmContext: un solo diálogo, titulado por #confirm-title). */
export const confirm = async (page, buttonText) => {
  const box = page.locator('[role="dialog"][aria-labelledby="confirm-title"]');
  await expect(box).toBeVisible();
  await box.getByRole('button', { name: buttonText, exact: true }).click();
  await expect(box).toBeHidden();
};

/**
 * Selector con buscador (SearchSelect, Autocomplete de MUI): escribe para filtrar y elige la opción
 * que contiene `optionText`.
 */
export const pickOption = async (page, scope, label, search, optionText = search) => {
  const input = scope.getByRole('combobox', { name: label, exact: true });
  await input.click();
  await input.fill(search);
  await page.getByRole('option').filter({ hasText: optionText }).first().click();
};

/** Select simple de MUI (TextField select de GenericFormSection). */
export const selectOption = async (page, scope, label, optionText) => {
  await scope.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: optionText, exact: true }).click();
};

/**
 * Campo de fecha o de fecha y hora de MUI X (secciones editables, role="group"): pone el foco, elige
 * todas las secciones y escribe los dígitos; la escritura empieza en la primera sección y cada una
 * pasa sola a la siguiente. `text`: "dd/mm/aaaa" o "dd/mm/aaaa HH:mm".
 */
export const typeDate = async (page, scope, label, text) => {
  const group = scope.getByRole('group', { name: label, exact: true });
  await group.click({ position: { x: 16, y: 16 } });
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text.replace(/\D/g, ''), { delay: 60 });
  await page.keyboard.press('Tab');
};

/**
 * Imagen PNG válida (firma de prueba): una raya oscura sobre fondo blanco de 120×40. Se arma aquí con
 * zlib para no versionar un binario; pdfkit la vuelve a leer al generar la fórmula.
 */
export const signaturePng = () => {
  const width = 120;
  const height = 40;
  const raw = Buffer.alloc((width * 3 + 1) * height, 0xff);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0; // filtro "none" de la fila
    if (y >= 18 && y <= 21) {
      for (let x = 10; x < width - 10; x += 1) raw.fill(0x20, y * (width * 3 + 1) + 1 + x * 3, y * (width * 3 + 1) + 4 + x * 3);
    }
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
};

// ---------------------------------------------------------------------------------------------
// Webhook de WhatsApp (ADR-0023): una entrega firmada como la haría Meta, con WHATSAPP_APP_SECRET.
// ---------------------------------------------------------------------------------------------

/**
 * Secreto con el que el servidor verifica la firma del webhook: la variable de entorno (el workflow la
 * define) o, en local, la de server/.env (el aprovisionador de desarrollo la genera). null si no está.
 */
export const whatsappAppSecret = () => {
  if (process.env.WHATSAPP_APP_SECRET) return process.env.WHATSAPP_APP_SECRET;
  const envFile = path.join(ROOT, '..', 'server', '.env');
  if (!fs.existsSync(envFile)) return null;
  const line = fs
    .readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .find((text) => text.startsWith('WHATSAPP_APP_SECRET='));
  return line?.slice('WHATSAPP_APP_SECRET='.length).trim() || null;
};

/**
 * Entrega al webhook (`/api/app/whatsappWebhook`) un cambio `messages` con cuerpo crudo y la firma
 * X-Hub-Signature-256. `request`: el APIRequestContext de la página (la ruta no usa la sesión).
 */
export const postWhatsappWebhook = async (request, value, secret = whatsappAppSecret()) => {
  const raw = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages', value }] }] }));
  const signature = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
  return request.post('/api/app/whatsappWebhook', { data: raw, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature } });
};
