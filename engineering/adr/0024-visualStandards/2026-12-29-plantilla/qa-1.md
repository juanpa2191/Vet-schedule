# Reporte funcional qa-1

```text
Corrida     qa-1 · fichas 1 a 4 (sin commit)
Entorno     npm run qa (cliente 3002, API 4002) · BD bdveterinaria_qa creada en esta corrida · prefijo QA-20261229-1340
Navegador   chrome-headless-shell (chromium 1255) con @playwright/test 1.66.1
Resultado   RECHAZADO
Escenarios  27 ✅ · 3 ❌ · 1 no ejecutado
```

Ajustes del entorno, sin tocar el proyecto: `API_RATE_LIMIT` alto y `FILES_DIR` apuntando al scratchpad (para que QA no use `server/storage`, la carpeta de desarrollo). El recorrido e2e corrió sobre una copia de `e2e/`. Los procesos de los puertos 3001 y 4001 no se tocaron; los de QA se detuvieron al terminar.

Capturas: `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/` (carpeta temporal).

## Escenarios

| # | Escenario · pasos | Esperado | Obtenido | |
| --- | --- | --- | --- | --- |
| 1 | Precio 1500.50 con teclado, leer por API | 1500.50 | 1500.50 | ✅ |
| 2 | Precio 1.234 | 1234.00 | 1234.00 | ✅ |
| 3 | Precio 1.234,56 | 1234.56 | 1234.56 | ✅ |
| 4 | Precio 0.750 en campo de dinero | 0.75 (encargo) | No se envía; el campo queda vacío con "Escribe un importe válido, con máximo dos decimales." | ❌ |
| 5 | Consulta: peso 12.5 y temperatura 38.5 | 12,5 y 38,5 | 12.500 y 38.5 | ✅ |
| 6 | Consulta: peso 1.500 | 1.5 | 1.500 (kg con tres decimales) | ✅ |
| 7 | Reabrir productos (1 a 3) y consultas (5, 6) y guardar sin cambios | Sin cambio | Mismo valor | ✅ |
| 8 | Fecha a medio escribir (15/03 sin año) en mascota y en filtros; guardar | No se borra ni se guarda | Se conserva, 0 envíos, no filtra | ✅ |
| 9 | 16 listados a 390 px: campos del ADR, semáforo, "Ver detalle", título solo en el header, un `h1`, sin scroll (vencido, stock bajo, venta abierta, sin autorización, entrada anulada, recordatorio fallido, clínica suspendida) | Según tabla del ADR | Cumple en los 16 (ver 10 para la legibilidad de Propietarios) | ✅ |
| 10 | Propietarios a 390 y 360: propietario sin autorización con nombre largo | El nombre que identifica la tarjeta se lee | La etiqueta "Sin consentimiento vigente" deja el nombre en 31 px (360) y 61 px (390), partido letra a letra | ❌ |
| 11 | Los 16 listados a 360 px | Sin scroll horizontal | 360/360 | ✅ |
| 12 | Teléfono, "Filtros" en ventas, caja, recordatorios, entradas y movimientos: cerrar (✕, Esc, fuera), reabrir, "Filtrar", "Limpiar", rango Desde/Hasta | Sin error; cerrar no aplica | Cumple; viajan `from`/`to` | ✅ |
| 13 | A 390, propietarios y productos: escribir, cerrar; escribir, "Filtrar"; limpiar. Selector Estado en ventas | Igual | Cumple | ✅ |
| 14 | 1440 px, 16 listados: filtros bajo cada columna; texto, desplegable, fechas | Filtran | Cumple (ver observaciones sobre usuarios y código DANE) | ✅ |
| 15 | 1440 px, Movimientos: elegir un filtro y "Limpiar filtros" | Botón para limpiar (DEC-051; antes el panel tenía "Limpiar") | No hay ningún botón "Limpiar": la tabla no tiene columna de acciones | ❌ |
| 16 | 1440 px, los otros 15 listados: "Limpiar filtros" | Restablece | Cumple | ✅ |
| 17 | Pestañas por estado con conteos | Filas = conteo | Cumple | ✅ |
| 18 | Etiqueta larga del filtro en Propietarios, Mascotas, Ventas y Productos (captura) | Informar si se corta y se entiende | Ventas cabe. Cortadas: "Documento, non", "Nombre, historia, micro", "Nombre, código, marc". Se entiende que es un buscador, no todo lo que busca | ✅ |
| 19 | 768 px, 16 listados (por debajo de `md` van tarjetas y panel, DEC-051) | Sin scroll; panel abre | Cumple | ✅ |
| 20 | Diálogos anidados: botón y Enter en el de adelante. Ninguna pantalla actual anida dos formularios, así que se montó `BaseDialog` real en el navegador (arnés sobre `/dev/components`) | Solo envía el de adelante | Solo "hijo" | ✅ |
| 21 | Administrador nuevo con contraseña temporal, 390 y 1440: ✕, Esc, clic fuera, URL directa, cambiarla | Solo el cambio; luego entra | Cumple | ✅ |
| 22 | "Cerrar sesión" al pie del menú, 390 y 1440 | Visible y cierra | `verify_token` 401 | ✅ |
| 23 | Sin conexión simulada y volver | Aviso aparece y se va | Cumple | ✅ |
| 24 | `/dev/components` a 360, 390, 768 y 1440 | Sin errores | Sin errores ni scroll | ✅ |
| 25 | Modo oscuro: listado a 390 y 1440, panel y desplegable de filtros | Textos legibles | Legibles | ✅ |
| 26 | Perfil solo de consulta: 14 listados a 390 y 1440 y 12 peticiones de creación; perfil sin "ver" | Sin botón; 403; fuera del menú | Cumple | ✅ |
| 27 | Administrador de la clínica B: listados filtrados con datos de A e ids de A | Vacío; 404 | Cumple | ✅ |
| 28 | Columnas de escritorio (diff de `headerName` y capturas) | Sin cambios | Mismos títulos y orden | ✅ |
| 29 | Auditoría del producto creado (BD QA) | Fila en `tbl_audit_log` | `PRODUCTO · CREAR · prd_sale_price = 1500.50` | ✅ |
| 30 | Recorrido e2e completo contra 3002 | Pasa | 60 pasan, 0 fallan (9,6 min) | ✅ |
| 31 | Ficha 4: utilidades de filtros del servidor | — | No ejecutado: ningún endpoint las usa; solo las cubren tests unitarios, que no se corrieron aquí | — |

## Fallas

### 4 · 0.750 en un campo de dinero

1. Productos, "Nuevo producto", tipo "Producto de venta", nombre cualquiera.
2. En "Precio de venta con IVA" escribir `0.750` y salir del campo. Guardar.

Esperado (encargo): 0.75. Obtenido: no se guarda y lo escrito desaparece del campo.
El desglose (ficha 1, tests unitarios) pide lo contrario: `0.750` → `null` con dos decimales. El encargo y la ficha se contradicen: lo debe decidir el orquestador.
Captura: `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/dec-precio-4-rechazado.png`

### 10 · Propietarios en el teléfono, nombre aplastado

1. Tener un propietario sin autorización vigente con nombre largo (p. ej. "María Fernanda Rodríguez Gutiérrez").
2. Abrir `/clinical/owners` a 360 o 390 px.

Esperado: nombre legible. Obtenido: columna de 31 px / 61 px. También se nota, menos, con el chip "Vigente: WhatsApp" (nombre en tres líneas).
Capturas: `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/nombre-real-360.png`, `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/nombre-real-390.png`

### 15 · Movimientos sin "Limpiar filtros" en escritorio

1. 1440 px, `/inventory/movements`.
2. Elegir "Movimiento" o una fecha.

Esperado: "Limpiar filtros". Obtenido: no existe; hay que quitar cada filtro por separado.
Captura: `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/movements-1440-sin-limpiar.png`

## Recorrido e2e

Ninguna falla del producto ni selector viejo. Una primera corrida no arrancó por el entorno (la copia no encontraba `exceljs` del servidor); se resolvió con `NODE_PATH`. La copia usa además una copia de `colombianHolidays.utils.js` y recibe `WHATSAPP_APP_SECRET` por variable. `E2E_BASE_URL` se exige igual a `http://localhost:3002`.

## Observaciones (no cuentan como falla)

- Con "Ver detalle" abierto, una vacuna inactiva muestra la etiqueta "Inactivo" dos veces.
- Municipios, filtro "Código DANE": con más de 5 caracteres el servidor responde 400 ("admite hasta 5 caracteres") y la tabla conserva el resultado anterior.
- Usuarios, filtro "Nombre o apellido": "Nombre Apellido" junto no encuentra nada (el servidor busca en cada campo por separado; no lo cambió esta corrida).
- Propietarios a 1440: la tabla mide 1112 px en 1104 (8 px de desplazamiento interno).
- Modo oscuro: la lista del desplegable del encabezado casi no tiene borde que la separe de la tabla (`dark-1440-desplegable.png`).
- Consola: sin errores ni páginas en blanco en las pantallas, salvo el 400 del código DANE.

## Datos preparados en la BD de QA

Sobre la clínica A que crea el e2e: productos vencido y con stock bajo, entrada anulada, propietarios sin autorización, venta abierta, turno abierto, vacuna inactiva, clínica suspendida. Dos valores se pusieron directo en la BD `_qa` porque la API no los permite: vencimiento pasado de un lote (`tbl_product_lots`) y un recordatorio en estado `FAILED`.

## Scripts

Contraseñas sustituidas por `<clave-de-prueba>`. `lib.mjs` lee las credenciales de `server/.env`. Van en `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-scripts/` junto a la copia `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-e2e/`.

### qa-e2e/qa.config.js

```js
import base from './playwright.config.js';
import path from 'node:path';
if (process.env.E2E_BASE_URL !== 'http://localhost:3002') throw new Error('E2E_BASE_URL no apunta a QA');
const executablePath = path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
export default { ...base, reporter: [['list']], projects: base.projects.map((p) => ({ ...p, use: { ...p.use, launchOptions: { executablePath } } })) };

```

### qa-e2e/run-e2e.sh

```bash
#!/bin/bash
ENVF=/g/Proyectos/Vet-schedule/server/.env
for v in SEED_PLATFORM_EMAIL SEED_PLATFORM_PASSWORD SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD WHATSAPP_APP_SECRET; do
  export $v="$(grep "^$v=" $ENVF | head -1 | cut -d= -f2- | tr -d '\r' | sed 's/^"\(.*\)"$/\1/')"
done
export NODE_PATH='G:\\Proyectos\\Vet-schedule\\server\\node_modules'
export E2E_BASE_URL=http://localhost:3002
cd "$(dirname "$0")"
npx playwright test -c qa.config.js "$@"

```

### qa-scripts/lib.mjs

```js
// Utilidades QA qa-1: solo contra http://localhost:3002 (QA).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCRATCH = path.resolve(HERE, '..');
const require = createRequire(path.join(SCRATCH, 'qa-e2e', 'package.json'));
export const { chromium, expect } = require('@playwright/test');
export const BASE = 'http://localhost:3002';
export const SHOTS = path.join(SCRATCH, 'qa-out', 'shots');
export const env = Object.fromEntries(fs.readFileSync('G:/Proyectos/Vet-schedule/server/.env', 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^"(.*)"$/, '$1')]));
export const state = () => JSON.parse(fs.readFileSync(path.join(SCRATCH, 'qa-e2e', '.state', 'run.json'), 'utf8'));
export const E2E_PASS = '<clave-de-prueba>';
export const adminA = () => ({ email: state().clinics.a.admin.email, password: E2E_PASS });
export const adminB = () => ({ email: state().clinics.b.admin.email, password: E2E_PASS });
export const platform = () => ({ email: env.SEED_PLATFORM_EMAIL, password: env.SEED_PLATFORM_PASSWORD });
export const errors = [];
export const launch = () => chromium.launch({ executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe') });
export async function session(browser, user, { width = 1440, height = 900, tag = '' } = {}) {
  const context = await browser.newContext({ baseURL: BASE, viewport: { width, height }, locale: 'es-CO', timezoneId: 'America/Bogota', hasTouch: width < 600 });
  const res = await context.request.post('/api/auth/login', { data: user });
  if (res.status() !== 200) throw new Error(`login ${res.status()} ${tag}`);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag}] ${new URL(page.url()).pathname} console: ${m.text().slice(0, 250)}`); });
  page.on('pageerror', (e) => errors.push(`[${tag}] ${new URL(page.url()).pathname} pageerror: ${e.message.slice(0, 250)}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`[${tag}] api ${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`); });
  // API con las cookies de la sesión
  const api = async (method, url, data, headers) => {
    const r = await context.request.fetch(`/api${url}`, { method, data, headers });
    let body = null; try { body = await r.json(); } catch {}
    return { status: r.status(), body };
  };
  return { context, page, api };
}
export const shot = async (page, name, full = true) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.waitForTimeout(500); const f = path.join(SHOTS, `${name}.png`); await page.screenshot({ path: f, fullPage: full }); return f; };
export const overflow = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
export const blank = (page) => page.evaluate(() => (document.querySelector('#root')?.innerText ?? '').trim().length < 10);
export const goto = async (page, url) => { await page.goto(url); await page.waitForLoadState('networkidle'); await page.waitForTimeout(300); };
export const results = [];
export const check = (id, ok, detail = '') => { results.push({ id, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${detail}`); };
export const done = () => { console.log(`--- ${results.filter((r) => r.ok).length} pass, ${results.filter((r) => !r.ok).length} fail`); console.log('ERRORES:\n' + errors.join('\n')); };

```

### qa-scripts/db.mjs

```js
// Conexión SOLO a la BD _qa.
import { createRequire } from 'node:module';
import { env } from './lib.mjs';
const require = createRequire('G:/Proyectos/Vet-schedule/server/package.json');
const mysql = require('mysql2/promise');
export async function db() {
  const u = new URL(env.DATABASE_URL);
  const database = `${u.pathname.slice(1).replace(/_qa$/, '')}_qa`;
  if (!database.endsWith('_qa')) throw new Error('no QA');
  return mysql.createConnection({ host: u.hostname, port: u.port || 3306, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database, dateStrings: true });
}

```

### qa-scripts/lists_def.mjs

```js
export const LISTS = [
  ['owners','/clinical/owners','Propietarios'],['pets','/clinical/pets','Mascotas'],['products','/inventory/products','Productos'],['sales','/billing/sales','Ventas'],
  ['cash','/billing/cashSessions','Caja'],['reminders','/clinical/reminders','Recordatorios'],['entries','/inventory/entries','Entradas'],['movements','/inventory/movements','Movimientos'],
  ['clinics','/platform/clinics','Clínicas'],['services','/admin/services','Servicios'],['vaccines','/admin/vaccines','Vacunas'],['breeds','/admin/breeds','Razas'],
  ['municipalities','/admin/municipalities','Municipios'],['species','/admin/species','Especies'],['users','/security/users','Usuarios'],['profiles','/security/profiles','Perfiles']];
```

### qa-scripts/lists.mjs

```js
import { launch, session, adminA, platform, goto, shot, overflow, blank, check, done } from './lib.mjs';
import { LISTS } from './lists_def.mjs';
const width = Number(process.argv[2]);
const b = await launch();
const A = await session(b, adminA(), { width, height: 844, tag: `A${width}` });
const PL = await session(b, platform(), { width, height: 844, tag: `PL${width}` });
for (const [key, url, title] of LISTS) {
  const { page } = key === 'clinics' ? PL : A;
  await goto(page, url);
  const o = await overflow(page);
  const info = await page.evaluate((title) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const titles = [...document.querySelectorAll('header *, main *')].filter((e) => e.children.length === 0 && e.textContent.trim() === title && vis(e)).map((e) => e.closest('header') ? 'header' : 'main');
    const cards = [...document.querySelectorAll('main .MuiCard-root')].filter((c) => !c.querySelector('.MuiCard-root') && c.querySelector('.MuiCardContent-root')).map((c) => ({ text: c.innerText.replace(/\s*\n\s*/g, ' / '), bl: getComputedStyle(c).borderLeftWidth + ' ' + getComputedStyle(c).borderLeftColor }));
    return { titles, h1: [...document.querySelectorAll('h1')].map((h) => h.textContent), cards, table: document.querySelectorAll('table').length };
  }, title);
  check(`${key}@${width} scroll`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
  check(`${key}@${width} titulo`, info.titles.length === 1 && info.titles[0] === 'header' && info.h1.length === 1 && !(await blank(page)), `${JSON.stringify(info.titles)} h1=${info.h1}`);
  check(`${key}@${width} tarjetas`, info.cards.length > 0 && info.table === 0, `n=${info.cards.length}`);
  for (const c of info.cards.slice(0, 6)) console.log(`   card ${c.bl} :: ${c.text}`);
  await shot(page, `list-${width}-${key}`);
  const more = page.getByRole('button', { name: 'Ver detalle' }).first();
  if (await more.count()) {
    await more.click(); await page.waitForTimeout(500);
    console.log('   detalle :: ' + (await page.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ has: page.getByRole('button', { name: 'Ocultar detalle' }) }).first().innerText()).replace(/\s*\n\s*/g, ' / '));
    const o2 = await overflow(page);
    check(`${key}@${width} scroll con detalle`, o2.sw <= o2.cw, `${o2.sw}/${o2.cw}`);
    await shot(page, `list-${width}-${key}-detalle`);
  } else console.log('   (sin Ver detalle)');
}
done();
await b.close();

```

### qa-scripts/montage.mjs

```js
import fs from 'node:fs';
import { launch, SHOTS } from './lib.mjs';
import path from 'node:path';
const [out, width, ...names] = process.argv.slice(2);
const b = await launch();
const p = await b.newPage({ viewport: { width: names.length * (Number(width) + 12), height: 600 } });
const html = names.map((n) => `<figure style="margin:0 6px;width:${width}px"><figcaption style="font:bold 14px sans-serif;background:#ff0">${n}</figcaption><img style="width:${width}px;border:1px solid #f0f" src="data:image/png;base64,${fs.readFileSync(path.join(SHOTS, n + '.png')).toString('base64')}"></figure>`).join('');
await p.setContent(`<body style="margin:0;display:flex;align-items:flex-start;background:#888">${html}</body>`);
await p.screenshot({ path: path.join(SHOTS, `m-${out}.png`), fullPage: true });
await b.close();

```

### qa-scripts/seed.mjs

```js
import { randomUUID as id } from 'node:crypto';
import fs from 'node:fs';
import { launch, session, adminA, platform, SCRATCH } from './lib.mjs';
const P = 'QA-20261229-1340';
const b = await launch();
const A = await session(b, adminA(), { tag: 'A' });
const K = () => ({ 'Idempotency-Key': id() });
const call = async (s, label, m, u, d) => { const r = await s.api(m, u, d, m === 'GET' ? undefined : K()); console.log(label, r.status, r.status >= 300 ? JSON.stringify(r.body).slice(0, 250) : JSON.stringify(r.body).slice(0, 160)); return r; };
const list = async (u, d = {}) => (await A.api('POST', u, { rows: 100, first: 0, ...d })).body.results;
const prod = async (name, extra = {}) => { await call(A, `prod ${name}`, 'POST', '/inventory/products/save_product', { name, type: 'MEDICAL_SUPPLY', unit: 'UNIT', vat: 'IVA_19', ...extra }); return (await list('/inventory/products/pagination_products', { search: name }))[0]; };
const expired = await prod(`${P} Vencido`);
const low = await prod(`${P} Bajo`, { minStock: '10' });
const entry = (supplier, lines, extra = {}) => call(A, `entry ${supplier}`, 'POST', '/inventory/stockMovements/create_entry', { date: '2026-12-29', supplier, lines, ...extra });
await entry(`${P} Prov vencido`, [{ prdId: expired.prdId, lotNumber: 'V1', expiryDate: '2026-12-01', quantity: '4' }]);
await entry(`${P} Prov anulado`, [{ prdId: low.prdId, lotNumber: 'B1', expiryDate: '2028-01-01', quantity: '2' }], { invoiceNumber: 'FAC-QA-9' });
const ent = (await list('/inventory/stockMovements/pagination_entries', { search: `${P} Prov anulado` }))[0];
if (ent) await call(A, 'void', 'PUT', '/inventory/stockMovements/void_entry', { senId: ent.senId, reason: 'Anulada por QA' });
// propietario sin autorización
await call(A, 'owner', 'POST', '/clinical/owners/save_owner', { documentType: 'CC', documentNumber: '77001122', name: `${P} Sin Consentimiento`, mobile: '3005550000', consent: { method: 'PAPER_SIGNED', channels: {} } });
const own = (await list('/clinical/owners/pagination_owners', { search: '77001122' }))[0];
await call(A, 'revoke', 'PUT', '/clinical/owners/revoke_consent', { ownId: own.ownId, reason: 'Revocado por QA' });
// venta abierta
await call(A, 'sale', 'POST', '/billing/sales/save_sale', { buyerType: 'OWNER', ownId: own.ownId, lines: [{ kind: 'PRODUCT', prdId: (await list('/inventory/products/pagination_products', { type: 'RETAIL' }))[0].prdId, quantity: '1', unitPrice: '12000', discount: '0' }] });
await call(A, 'cash open', 'POST', '/billing/cashSessions/open_cash_session', { openingAmount: '20000' });
// clínica suspendida (propia de QA)
const PL = await session(b, platform(), { tag: 'PL' });
fs.writeFileSync(`${SCRATCH}/qa-out/seed.json`, JSON.stringify({ P, expired: expired.prdId, low: low.prdId, owner: own.ownId }));
console.log((await A.api('POST', '/billing/sales/pagination_sales', { rows: 10, first: 0 })).body.results.map((x) => [x.state, x.buyerName, x.total]));
await b.close();

```

### qa-scripts/seed2.mjs

```js
import { randomUUID as id } from 'node:crypto';
import fs from 'node:fs';
import { launch, session, adminA, platform, SCRATCH, state } from './lib.mjs';
import { db } from './db.mjs';
const { P, expired } = JSON.parse(fs.readFileSync(`${SCRATCH}/qa-out/seed.json`));
const b = await launch();
const A = await session(b, adminA(), { tag: 'A' });
const PL = await session(b, platform(), { tag: 'PL' });
const K = () => ({ 'Idempotency-Key': id() });
const call = async (s, label, m, u, d) => { const r = await s.api(m, u, d, K()); console.log(label, r.status, JSON.stringify(r.body).slice(0, 200)); return r; };

const nit = (n) => { const w = [3,7,13,17,19,23,29,37,41,43,47,53,59,67,71]; const s = String(n).split('').reverse().reduce((t, d, i) => t + d * w[i], 0) % 11; return `${n}-${s > 1 ? 11 - s : s}`; };
const ci = await call(PL, 'clinic', 'POST', '/platform/clinics/create_clinic', { name: `${P} Clinica Suspendida`, taxId: nit(900111222), phone: '6045550000', address: 'Calle 1', city: 'Cali', timezone: 'America/Bogota', adminName: 'Qa', adminLastname: 'Admin', adminEmail: 'qa.susp@e2e.local' });
const rows = (await PL.api('POST', '/platform/clinics/pagination_clinics', { rows: 20, first: 0 })).body.results;
const q = rows.find((x) => x.name.includes('Suspendida'));
if (q) await call(PL, 'suspend', 'PUT', '/platform/clinics/change_status_clinic', { cliId: q.cliId, staId: 2 });
const vs = (await A.api('POST', '/admin/vaccines/pagination_vaccines', { rows: 20, first: 0 })).body.results;
console.log('vacunas', Object.keys(vs[0]));
await call(A, 'vaccine off', 'PUT', '/admin/vaccines/change_status_vaccine', { vcnId: vs[0].vcnId, staId: 2 });
await b.close();

```

### qa-scripts/dbrem2.mjs

```js
import { db } from './db.mjs';
const c = await db();
const [a] = await c.query("UPDATE tbl_reminders SET rem_state='FAILED', rem_last_error='Fallo simulado QA' WHERE rem_type='DEWORMING_DUE'");
console.log('FAILED', a.affectedRows);
await c.end();

```

### qa-scripts/mfilters.mjs

```js
import { launch, session, adminA, goto, shot, overflow, check, done } from './lib.mjs';
const b = await launch();
const { page } = await session(b, adminA(), { width: 390, height: 844, tag: 'mf' });
let reqs = [];
page.on('request', (r) => { if (/\/pagination_/.test(r.url())) reqs.push(r.postDataJSON()); });
const cards = () => page.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ has: page.getByRole('button', { name: /Ver detalle/ }) }).count();
const sheet = page.getByRole('dialog', { name: 'Filtros' });
const open = async () => { await page.getByRole('button', { name: /^Filtros/ }).click(); await sheet.waitFor(); await page.waitForTimeout(400); };
const date = async (label, digits) => { const g = sheet.getByRole('group', { name: label }); await g.getByRole('spinbutton').first().click(); await page.keyboard.type(digits, { delay: 60 }); };
const wait = () => page.waitForTimeout(1200);
const FILTERS = (r) => { const { rows, first, sortField, sortOrder, ...f } = r ?? {}; return f; };
const L = (k) => ({ reminders: 'Fecha programada', cash: 'Apertura' }[k] ?? 'Fecha');
for (const [key, url] of [['sales','/billing/sales'],['cash','/billing/cashSessions'],['reminders','/clinical/reminders'],['entries','/inventory/entries'],['movements','/inventory/movements']]) {
  await goto(page, url); await wait();
  const n0 = await cards(); reqs = [];
  for (const how of ['Cerrar', 'Escape', 'fuera']) {
    await open(); await date(L(key) + ' desde', '30122026'); await wait();
    if (how === 'Cerrar') { await shot(page, `mf-${key}-panel`, false); await sheet.getByRole('button', { name: 'Cerrar' }).click(); }
    else if (how === 'Escape') await page.keyboard.press('Escape');
    else await page.mouse.click(195, 30);
    await sheet.waitFor({ state: 'hidden' }); await wait();
    const n = await cards();
    check(`${key} cerrar(${how}) sin filtrar`, n === n0 && reqs.every((r) => !r.from), `tarjetas ${n0}->${n}, peticiones con from: ${reqs.filter((r) => r.from).length}`);
  }
  await open();
  const g = sheet.getByRole('group', { name: L(key) + ' desde' });
  check(`${key} reabrir descarta lo no aplicado`, !(await g.innerText()).includes('2026'), (await g.innerText()).replace(/\s/g, ''));
  await date(L(key) + ' desde', '30122026');
  reqs = []; await sheet.getByRole('button', { name: 'Filtrar' }).click(); await sheet.waitFor({ state: 'hidden' }); await wait();
  check(`${key} Filtrar aplica desde`, (await cards()) === 0 && reqs.at(-1)?.from === '2026-12-30', `tarjetas=${await cards()} ${JSON.stringify(FILTERS(reqs.at(-1)))}`);
  await shot(page, `mf-${key}-filtrado`, false);
  reqs = []; await page.getByRole('button', { name: 'Limpiar', exact: true }).click(); await wait();
  check(`${key} Limpiar restablece`, (await cards()) === n0 && !reqs.at(-1)?.from, `tarjetas=${await cards()}/${n0}`);
  // rango Desde/Hasta
  await open();
  await date(L(key) + ' desde', '29122026');
  await date(L(key) + ' hasta', '29122026');
  reqs = []; await sheet.getByRole('button', { name: 'Filtrar' }).click(); await wait();
  check(`${key} rango hoy-hoy`, (await cards()) === n0 && reqs.at(-1)?.from === '2026-12-29' && reqs.at(-1)?.to === '2026-12-29' && !reqs.at(-1)?.dateFrom, `tarjetas=${await cards()} ${JSON.stringify(FILTERS(reqs.at(-1)))}`);
  await page.getByRole('button', { name: 'Limpiar', exact: true }).click(); await wait();
  await open(); await date(L(key) + ' hasta', '28122026');
  reqs = []; await sheet.getByRole('button', { name: 'Filtrar' }).click(); await wait();
  check(`${key} hasta ayer`, (await cards()) === 0 && reqs.at(-1)?.to === '2026-12-28', `tarjetas=${await cards()}`);
  // limpiar dentro del panel
  await open(); await sheet.getByRole('button', { name: 'Limpiar', exact: true }).click(); reqs = [];
  await sheet.getByRole('button', { name: 'Filtrar' }).click(); await wait();
  check(`${key} Limpiar del panel + Filtrar`, (await cards()) === n0, `tarjetas=${await cards()}/${n0}`);
  const o = await overflow(page); check(`${key} scroll`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
}
// select y texto
await goto(page, '/billing/sales'); await wait();
await open(); await sheet.getByRole('combobox', { name: 'Filtrar por Estado' }).click(); await page.getByRole('option', { name: 'Abierta' }).click();
reqs = []; await sheet.getByRole('button', { name: 'Filtrar' }).click(); await wait();
check('sales select Estado=Abierta', (await cards()) === 1 && reqs.at(-1)?.state === 'OPEN', JSON.stringify(FILTERS(reqs.at(-1))));
done(); await b.close();

```

### qa-scripts/desk.mjs

```js
import { launch, session, adminA, platform, goto, shot, overflow, check, done } from './lib.mjs';
import { LISTS } from './lists_def.mjs';
const width = Number(process.argv[2] ?? 1440);
const b = await launch();
const A = await session(b, adminA(), { width, height: 900, tag: `dA${width}` });
const PL = await session(b, platform(), { width, height: 900, tag: `dPL${width}` });
const only = process.argv[3];
for (const [key, url, title] of only ? LISTS.slice(LISTS.findIndex((l) => l[0] === only)) : LISTS) {
  const { page } = key === 'clinics' ? PL : A;
  let last = null, lastRes = null;
  const onReq = (r) => { if (/\/pagination_/.test(r.url())) last = r.postDataJSON(); };
  page.on('request', onReq);
  await goto(page, url); await page.waitForTimeout(600);
  const thead = page.locator('main thead tr');
  if (!(await page.locator('main table').count())) { check(`${key}@${width} tabla`, false, 'sin tabla (tarjetas)'); page.off('request', onReq); continue; }
  const rows = () => page.locator('main tbody tr').count();
  const settle = () => page.waitForTimeout(1100);
  const heads = await thead.first().locator('th').allInnerTexts();
  const inputs = thead.nth(1).locator('input:not([aria-hidden="true"])');
  const info = await thead.nth(1).evaluate((tr) => [...tr.querySelectorAll('td')].map((td) => [...td.querySelectorAll('input:not([aria-hidden]), [role="group"]')].map((i) => {
    if (i.getAttribute('role') === 'group') return { date: (i.closest('.MuiFormControl-root')?.querySelector('label')?.textContent) };
    const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(i).font;
    return { al: i.getAttribute('aria-label'), ph: i.placeholder, need: Math.ceil(c.measureText(i.placeholder).width), has: i.clientWidth };
  })));
  const o = await overflow(page);
  const tc = await page.locator('main .MuiTableContainer-root').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  check(`${key}@${width} fila de filtros`, (await thead.count()) === 2 && info.flat().length > 0 && o.sw <= o.cw, `col=[${heads.join(', ')}] filtros=${JSON.stringify(info)} tabla ${tc.sw}/${tc.cw} pagina ${o.sw}/${o.cw}`);
  await shot(page, `desk-${width}-${key}`);
  const n0 = await rows();
  // pestañas
  const tabs = page.locator('main [role="tab"]');
  for (let i = (await tabs.count()) - 1; i >= 0; i--) {
    const t = (await tabs.nth(i).innerText()).replace(/\s+/g, ' ');
    await tabs.nth(i).click(); await settle();
    const count = Number(t.match(/(\d+)\s*$/)?.[1]);
    const shown = Math.min(count, last?.rows ?? 10);
    check(`${key}@${width} pestaña ${t}`, (await rows()) === shown, `filas=${await rows()}`);
  }
  const clear = page.getByRole('button', { name: 'Limpiar filtros' });
  const restore = async (label) => { if (await clear.count()) await clear.click(); else { check(`${key}@${width} existe "Limpiar filtros" (${label})`, false, 'no hay botón; se recarga'); await page.reload(); await page.waitForLoadState('networkidle'); } await settle(); check(`${key}@${width} limpiar tras ${label}`, (await rows()) === n0, `${await rows()}/${n0}`); };
  // texto
  const texts = thead.nth(1).locator('input[aria-label^="Filtrar por"]:not([role="combobox"])');
  for (let i = 0; i < await texts.count(); i++) {
    const label = await texts.nth(i).getAttribute('aria-label');
    await texts.nth(i).fill('zzzzzz-no-existe'); await settle();
    const empty = await page.getByText(/coincide con los filtros|No hay|Todavía no/).count();
    check(`${key}@${width} texto sin coincidencia ${label}`, (await rows()) === 0 && empty > 0, `filas=${await rows()}`);
    await restore(label);
    // con coincidencia: parte de una celda de la columna
    const col = await texts.nth(i).evaluate((e) => e.closest('td').cellIndex);
    const value = (await page.locator('main tbody tr').first().locator('td').nth(col).innerText()).split('\n')[0].trim();
    const term = value.slice(0, 8);
    if (term && term !== '—') { await texts.nth(i).fill(term); await settle(); const n = await rows(); check(`${key}@${width} texto "${term}" ${label}`, n >= 1 && n <= n0 && (await page.locator('main tbody').innerText()).toLowerCase().includes(term.toLowerCase()), `filas=${n}`); await restore(label); }
  }
  // desplegables
  const combos = thead.nth(1).locator('[role="combobox"]');
  for (let i = 0; i < await combos.count(); i++) {
    const label = await combos.nth(i).getAttribute('aria-label');
    await combos.nth(i).click(); await page.waitForTimeout(300);
    const opts = await page.getByRole('option').allInnerTexts();
    if (!opts.length) { check(`${key}@${width} desplegable ${label}`, false, 'sin opciones'); await page.keyboard.press('Escape'); continue; }
    await page.getByRole('option').first().click(); await settle();
    const col = await combos.nth(i).evaluate((e) => e.closest('td').cellIndex);
    const cells = await page.locator(`main tbody tr td:nth-child(${col + 1})`).allInnerTexts();
    const n = await rows();
    check(`${key}@${width} desplegable ${label}="${opts[0]}"`, n <= n0, `filas=${n}/${n0} celdas=${JSON.stringify([...new Set(cells.map((c) => c.replace(/\s+/g, ' ')))].slice(0, 4))} req=${JSON.stringify(last)}`);
    await restore(label);
  }
  // fechas
  const groups = thead.nth(1).getByRole('group');
  if (await groups.count() === 2) {
    const type = async (i, d) => { await groups.nth(i).getByRole('spinbutton').first().click(); await page.keyboard.type(d, { delay: 60 }); await settle(); };
    await type(0, '30122026'); check(`${key}@${width} desde mañana`, (await rows()) === 0 && last?.from === '2026-12-30', `filas=${await rows()} from=${last?.from}`); await restore('desde');
    await type(1, '28122026'); check(`${key}@${width} hasta ayer`, (await rows()) === 0 && last?.to === '2026-12-28', `filas=${await rows()} to=${last?.to}`); await restore('hasta');
    await type(0, '29122026'); await type(1, '29122026'); check(`${key}@${width} desde-hasta hoy`, (await rows()) === n0 && last?.from === '2026-12-29' && last?.to === '2026-12-29', `filas=${await rows()}/${n0}`); await restore('rango');
    await type(0, '3012'); check(`${key}@${width} fecha a medias no filtra ni se borra`, (await rows()) === n0 && !last?.from && /30\D*12/.test(await groups.nth(0).innerText()), `filas=${await rows()} campo=${(await groups.nth(0).innerText()).replace(/\s/g, '')}`);
    await page.reload(); await page.waitForLoadState('networkidle');
  }
  page.off('request', onReq);
}
done(); await b.close();

```

### qa-scripts/retest.mjs

```js
import { launch, session, adminA, goto, check, done, shot } from './lib.mjs';
const b = await launch();
const { page, api } = await session(b, adminA(), { tag: 'rt' });
const rows = () => page.locator('main tbody tr').count();
const fill = async (label, v) => { await page.getByRole('textbox', { name: `Filtrar por ${label}` }).fill(v); await page.waitForTimeout(1200); };
await goto(page, '/security/users');
await fill('Nombre o apellido', 'Ana'); check('usuarios nombre Ana', (await rows()) === 1, `filas=${await rows()}`);
await fill('Nombre o apellido', ''); await fill('Correo', 'vet.a'); check('usuarios correo vet.a', (await rows()) === 1, `filas=${await rows()}`);
await page.getByRole('button', { name: 'Limpiar filtros' }).click(); await page.waitForTimeout(1200); check('usuarios limpiar', (await rows()) === 2, `filas=${await rows()}`);
await goto(page, '/admin/municipalities'); const n = await rows();
await fill('Código DANE', 'zzzz'); check('municipios código sin coincidencia (4)', (await rows()) === 0, `filas=${await rows()}`);
await fill('Código DANE', '8100'); check('municipios código 8100', (await rows()) === 1, `filas=${await rows()}`);
await fill('Código DANE', '810012'); console.log('   6 caracteres: filas=' + await rows() + ' toast=' + (await page.locator('.Toastify').innerText()).replace(/\n/g, ' '));
await goto(page, '/inventory/movements'); await shot(page, 'movements-1440-filtrado', false);
await page.getByRole('combobox', { name: 'Filtrar por Movimiento' }).click(); await page.getByRole('option').first().click(); await page.waitForTimeout(1200);
check('movimientos 1440 botón "Limpiar filtros" o "Limpiar"', (await page.getByRole('button', { name: /^Limpiar( filtros)?$/ }).count()) > 0, `botones=${await page.getByRole('button', { name: /^Limpiar( filtros)?$/ }).count()} filas=${await rows()}`);
await shot(page, 'movements-1440-sin-limpiar', false);
done(); await b.close();

```

### qa-scripts/crop.mjs

```js
import { launch, session, adminA, goto, shot, overflow } from './lib.mjs';
const b = await launch();
const w = Number(process.argv[2]);
const { page } = await session(b, adminA(), { width: w, height: 700, tag: 'crop' });
for (const [k, u] of [['owners','/clinical/owners'],['pets','/clinical/pets'],['products','/inventory/products'],['sales','/billing/sales']]) {
  await goto(page, u); await page.waitForTimeout(600); await shot(page, `crop-${w}-${k}`, false);
  console.log(k, JSON.stringify(await overflow(page)), 'tabla', await page.locator('main table').count());
}
await b.close();

```

### qa-scripts/dec.mjs

```js
import { launch, session, adminA, state, goto, shot, check, done } from './lib.mjs';
const b = await launch();
const A = await session(b, adminA(), { tag: 'dec' });
const { page } = A;
const P = 'QA-20261229-1340';
const field = (scope, l) => scope.getByLabel(new RegExp(`^${l.replace(/[()]/g, '\\$&')}(\\s*\\*)?$`));
const pick = async (scope, label, text) => { const i = scope.getByRole('combobox', { name: label, exact: true }); await i.click(); await i.fill(text); await page.getByRole('option').filter({ hasText: text }).first().click(); };
const PRICE = 'Precio de venta con IVA (opcional)';
const type = async (scope, label, text) => { const f = field(scope, label); await f.click(); await page.keyboard.press('Control+a'); await page.keyboard.type(text, { delay: 50 }); await page.keyboard.press('Tab'); return f; };
const price = async (id) => (await A.api('GET', `/inventory/products/get_product?prdId=${id}`)).body;
const CASES = [['1500.50', '1500.50'], ['1.234', '1234.00'], ['1.234,56', '1234.56'], ['0.750', '0.75']];
let n = 0;
for (const [typed, expected] of process.argv[2] === 'consultas' ? [] : CASES) {
  const name = `${P} DEC ${++n}-${Date.now() % 10000}`;
  await goto(page, '/inventory/products');
  await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
  const form = page.getByRole('dialog', { name: 'Nuevo producto' });
  await pick(form, 'Tipo', 'Producto de venta');
  await field(form, 'Nombre').fill(name);
  const f = await type(form, PRICE, typed);
  const shown = await f.inputValue();
  const resP = page.waitForResponse((r) => r.url().includes('save_product'), { timeout: 4000 }).catch(() => null);
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  const res = await resP;
  if (!res) { const msg = await form.locator('.Mui-error').allInnerTexts(); await shot(page, `dec-precio-${n}-rechazado`, false); check(`precio ${typed} -> ${expected}`, false, `no se envía; campo="${shown}" errores=${JSON.stringify(msg)}`); await page.keyboard.press('Escape'); continue; }
  const req = res.request().postDataJSON(); const body = await res.json();
  const stored = (await price(body.prdId)).salePrice ?? (await price(body.prdId)).product?.salePrice;
  check(`precio ${typed} -> ${expected}`, Number(stored) === Number(expected), `enviado=${req.salePrice} leído=${stored} campo="${shown}"`);
  // reabrir y guardar sin cambios
  await goto(page, '/inventory/products');
  const row = page.getByRole('row').filter({ hasText: name });
  await row.waitFor();
  const direct = row.getByRole('button', { name: 'Editar', exact: true });
  if (await direct.count()) await direct.click(); else { await row.getByRole('button', { name: 'Acciones' }).click(); await page.getByRole('menuitem', { name: 'Editar', exact: true }).click(); }
  const edit = page.getByRole('dialog', { name: /Editar/ });
  await page.waitForTimeout(800);
  const again = await field(edit, PRICE).inputValue();
  await field(edit, PRICE).click(); const editable = await field(edit, PRICE).inputValue(); await page.keyboard.press('Tab');
  const res2P = page.waitForResponse((r) => r.url().includes('save_product'));
  await edit.getByRole('button', { name: 'Guardar', exact: true }).click();
  const res2 = await res2P;
  const stored2 = (await price(body.prdId)).salePrice;
  check(`precio ${typed}: reabrir y guardar sin cambios`, res2.status() < 300 && stored2 === stored, `muestra="${again}" al entrar="${editable}" enviado=${res2.request().postDataJSON().salePrice} leído=${stored2}`);
}
// consultas
const s = state();
const V = await session(b, { email: s.vetA.email, password: s.vetA.password }, { tag: 'vet' });
const vp = V.page;
const openFicha = async () => {
  await goto(vp, '/clinical/pets');
  const row = vp.getByRole('row').filter({ hasText: s.petA.name });
  await row.waitFor();
  const direct = row.getByRole('button', { name: 'Ver ficha', exact: true });
  if (await direct.count()) await direct.click(); else { await row.getByRole('button', { name: 'Acciones' }).click(); await vp.getByRole('menuitem', { name: 'Ver ficha' }).click(); }
  const d = vp.getByRole('dialog').first(); await d.getByRole('button', { name: 'Nueva consulta' }).waitFor(); return d;
};
const vtype = async (scope, label, text) => { const f = scope.getByLabel(new RegExp(`^${label}(\\s*\\*)?$`)); await f.click(); await vp.keyboard.press('Control+a'); await vp.keyboard.type(text, { delay: 50 }); await vp.keyboard.press('Tab'); return f; };
for (const [w, t, we, te] of [['12.5', '38.5', 12.5, 38.5], ['1.500', '38.5', 1.5, 38.5]]) {
  let d = await openFicha();
  await d.getByRole('button', { name: 'Nueva consulta' }).click();
  const form = vp.getByRole('dialog', { name: 'Nueva consulta' });
  const motivo = `${P} peso ${w} ${Date.now() % 10000}`;
  await vtype(form, 'Motivo de consulta', motivo);
  await vtype(form, 'Anamnesis', 'QA decimales');
  const fw = await vtype(form, 'Peso', w); const ft = await vtype(form, 'Temperatura', t);
  const shown = `${await fw.inputValue()} / ${await ft.inputValue()}`;
  await shot(vp, `dec-consulta-${w}`, false);
  const rp = vp.waitForResponse((r) => r.url().includes('save_consultation'));
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  const r = await rp; const body = await r.json(); const req = r.request().postDataJSON();
  const clrId = body.clrId ?? body.data?.clrId;
  const get = async () => { const g = await V.api('GET', `/clinical/consultations/get_consultation?clrId=${clrId}`); return g.body.consultation ?? g.body; };
  const c = await get();
  check(`consulta peso ${w} temp ${t}`, Number(c.weightKg) === we && Number(c.temperatureC) === te, `enviado=${req.weightKg}/${req.temperatureC} leído=${c.weightKg}/${c.temperatureC} campo="${shown}"`);
  await form.waitFor({ state: 'hidden' });
  await d.getByRole('button').filter({ hasText: 'Consulta' }).filter({ hasText: 'En elaboración' }).first().click();
  const rec = vp.getByRole('dialog', { name: /^Consulta · / });
  await rec.getByText(motivo, { exact: true }).waitFor();
  console.log('   detalle: ' + ((await rec.innerText()).match(/(Peso|Temperatura)[^\n]*\n?[^\n]*/g) ?? []).join(' | ').replace(/\n/g, ' '));
  await rec.getByRole('button', { name: 'Editar' }).click();
  const edit = vp.getByRole('dialog', { name: /Editar/ });
  await vp.waitForTimeout(800);
  const again = `${await edit.getByLabel(/^Peso/).inputValue()} / ${await edit.getByLabel(/^Temperatura/).inputValue()}`;
  const rp2 = vp.waitForResponse((x) => x.url().includes('save_consultation'));
  await edit.getByRole('button', { name: 'Guardar', exact: true }).click();
  const r2 = await rp2; const c2 = await get();
  check(`consulta ${w}: reabrir y guardar sin cambios`, r2.status() < 300 && c2.weightKg === c.weightKg && c2.temperatureC === c.temperatureC, `muestra="${again}" enviado=${r2.request().postDataJSON().weightKg}/${r2.request().postDataJSON().temperatureC} leído=${c2.weightKg}/${c2.temperatureC}`);
}
done(); await b.close();

```

### qa-scripts/misc.mjs

```js
import { randomUUID as id } from 'node:crypto';
import { launch, session, adminA, adminB, platform, state, goto, shot, overflow, blank, check, done, errors, BASE } from './lib.mjs';
const P = 'QA-20261229-1340';
const K = () => ({ 'Idempotency-Key': id() });
const b = await launch();
const A = await session(b, adminA(), { tag: 'A' });
const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name} (excepción)`, false, e.message.split('\n').slice(0, 4).join(' ')); } };
const only = process.argv[2];
const run = async (name, fn) => { if (!only || only === name) await step(name, fn); };

await run('nombre', async () => {
  await A.api('POST', '/clinical/owners/save_owner', { documentType: 'CC', documentNumber: '52888111', name: 'María Fernanda Rodríguez Gutiérrez', mobile: '3112223344', consent: { method: 'PAPER_SIGNED', channels: {} } }, K());
  const o = (await A.api('POST', '/clinical/owners/pagination_owners', { rows: 5, first: 0, search: '52888111' })).body.results[0];
  await A.api('PUT', '/clinical/owners/revoke_consent', { ownId: o.ownId, reason: 'Revocado por QA' }, K());
  for (const w of [360, 390]) {
    const s = await session(b, adminA(), { width: w, height: 700, tag: `n${w}` });
    await goto(s.page, '/clinical/owners'); await shot(s.page, `nombre-real-${w}`, false);
    const t = s.page.getByText('María Fernanda Rodríguez Gutiérrez').first();
    const box = await t.evaluate((e) => ({ w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }));
    check(`propietario sin autorización @${w}: el nombre se lee (columna >= 120px)`, box.w >= 120, `ancho del título=${box.w}px alto=${box.h}px`);
  }
});

await run('movil-texto', async () => {
  const s = await session(b, adminA(), { width: 390, height: 844, tag: 'm390' });
  for (const [url, label, term] of [['/clinical/owners', 'Documento, nombre o móvil', '77001122'], ['/inventory/products', 'Nombre, código, marca o presentación', 'Meloxicam']]) {
    await goto(s.page, url);
    const cards = () => s.page.getByRole('button', { name: 'Ver detalle' }).count();
    const n = await cards();
    const sheet = s.page.getByRole('dialog', { name: 'Filtros' });
    await s.page.getByRole('button', { name: /^Filtros/ }).click();
    await sheet.getByRole('textbox', { name: `Filtrar por ${label}` }).fill(term); await s.page.waitForTimeout(900);
    await sheet.getByRole('button', { name: 'Cerrar' }).click(); await s.page.waitForTimeout(900);
    check(`móvil ${url}: cerrar sin filtrar no cambia`, (await cards()) === n, `${await cards()}/${n}`);
    await s.page.getByRole('button', { name: /^Filtros/ }).click();
    await sheet.getByRole('textbox', { name: `Filtrar por ${label}` }).fill(term);
    await sheet.getByRole('button', { name: 'Filtrar' }).click(); await s.page.waitForTimeout(1200);
    check(`móvil ${url}: Filtrar sí`, (await cards()) === 1, `tarjetas=${await cards()}`);
    await s.page.getByRole('button', { name: 'Limpiar', exact: true }).click(); await s.page.waitForTimeout(1200);
    check(`móvil ${url}: Limpiar`, (await cards()) === n, `${await cards()}/${n}`);
  }
});

await run('768', async () => {
  const s = await session(b, adminA(), { width: 768, height: 900, tag: 'w768' });
  const pl = await session(b, platform(), { width: 768, height: 900, tag: 'w768pl' });
  const { LISTS } = await import('./lists_def.mjs');
  for (const [key, url] of LISTS) {
    const { page } = key === 'clinics' ? pl : s;
    await goto(page, url); await page.waitForTimeout(400);
    const o = await overflow(page);
    const hasF = await page.getByRole('button', { name: /^Filtros/ }).count();
    let sheetOk = false;
    if (hasF) { await page.getByRole('button', { name: /^Filtros/ }).click(); const d = page.getByRole('dialog', { name: 'Filtros' }); await d.waitFor(); sheetOk = (await d.locator('input').count()) > 0; await d.getByRole('button', { name: 'Cerrar' }).click(); await d.waitFor({ state: 'hidden' }); }
    check(`${key}@768 tarjetas+Filtros, sin scroll`, o.sw <= o.cw && sheetOk && !(await blank(page)), `${o.sw}/${o.cw} filtros=${hasF} tablas=${await page.locator('main table').count()}`);
    await shot(page, `w768-${key}`, false);
  }
});

await run('dialogos', async () => {
  const s = await session(b, adminA(), { tag: 'dlg' });
  await goto(s.page, '/dev/components');
  const [r, rd, mui] = await s.page.evaluate(async () => {
    const code = await (await fetch('/src/ui-component/extended/BaseDialog.jsx')).text();
    const main = await (await fetch('/src/main.jsx')).text();
    const pick = (re, t) => t.match(re)?.[0];
    return [pick(/\/node_modules\/\.vite\/deps\/react\.js\?v=\w+/, code) ?? pick(/\/node_modules\/\.vite\/deps\/react\.js\?v=\w+/, main), pick(/\/node_modules\/\.vite\/deps\/react-dom_client\.js\?v=\w+/, main), pick(/\/node_modules\/\.vite\/deps\/@mui_material\.js\?v=\w+/, code)];
  });
  console.log('   deps', r, rd, mui);
  await s.page.evaluate(async ([r, rd, mui]) => {
    const M = await import(mui);
    const React = (await import(r)).default; const RD = (await import(rd)).default;
    const Base = (await import('/src/ui-component/extended/BaseDialog.jsx')).default;
    window.__sent = [];
    const el = document.createElement('div'); document.body.appendChild(el);
    const h = React.createElement;
    RD.createRoot(el).render(h(M.ThemeProvider, { theme: M.createTheme() }, h(Base, { open: true, title: 'QA padre', onClose() {}, onSubmit: (e) => { e.preventDefault(); window.__sent.push('padre'); }, submitText: 'Guardar padre' },
      h(Base, { open: true, title: 'QA hijo', onClose() {}, onSubmit: (e) => { e.preventDefault(); window.__sent.push('hijo'); }, submitText: 'Guardar hijo' }, h('input', { 'aria-label': 'campo hijo' })))));
  }, [r, rd, mui]);
  await s.page.getByRole('button', { name: 'Guardar hijo' }).click(); await s.page.waitForTimeout(300);
  await s.page.getByLabel('campo hijo').press('Enter'); await s.page.waitForTimeout(300);
  const sent = await s.page.evaluate(() => window.__sent);
  check('diálogo anidado (arnés en navegador con BaseDialog real): solo envía el de adelante', sent.length === 2 && sent.every((x) => x === 'hijo'), JSON.stringify(sent));
  await shot(s.page, 'dialogo-anidado', false);
});

await run('temporal', async () => {
  const PL = await session(b, platform(), { tag: 'PL' });
  const nit = (n) => { const w = [3,7,13,17,19,23,29,37,41,43,47,53,59,67,71]; const s = String(n).split('').reverse().reduce((t, d, i) => t + d * w[i], 0) % 11; return `${n}-${s > 1 ? 11 - s : s}`; };
  const email = `qa.temp.${Date.now()}@e2e.local`;
  const r = await PL.api('POST', '/platform/clinics/create_clinic', { name: `${P} Temporal ${Date.now() % 100000}`, taxId: nit(910000000 + (Date.now() % 100000)), phone: '6045550000', address: 'Calle 1', city: 'Cali', timezone: 'America/Bogota', adminName: 'Qa', adminLastname: 'Temporal', adminEmail: email }, K());
  const temp = r.body.temporaryPassword;
  for (const w of [390, 1440]) {
    const context = await b.newContext({ baseURL: BASE, viewport: { width: w, height: 844 }, locale: 'es-CO' });
    const page = await context.newPage(); page.on('pageerror', (e) => errors.push(`[temp] ${e.message}`));
    await page.goto('/login');
    await page.getByLabel(/^Correo/).fill(email); await page.getByLabel(/^Contraseña/).first().fill(temp);
    await page.getByRole('button', { name: 'Ingresar' }).click();
    const d = page.getByRole('dialog', { name: 'Cambia tu contraseña' }); await d.waitFor(); await page.waitForTimeout(800);
    const bg = (await page.locator('main').innerText().catch(() => '')).trim();
    check(`contraseña temporal @${w}: solo el cambio obligatorio`, (await page.getByRole('dialog').count()) === 1 && bg.length < 40, `main="${bg.slice(0, 80)}"`);
    const closeBtns = await d.getByRole('button', { name: /Cerrar|Cancelar/ }).count();
    await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await page.waitForTimeout(600);
    check(`contraseña temporal @${w}: no se cierra (✕/Esc/fuera)`, closeBtns === 0 && (await d.isVisible()), `botones cerrar=${closeBtns}`);
    const o = await overflow(page); check(`contraseña temporal @${w}: sin scroll horizontal`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
    await shot(page, `temporal-${w}`, false);
    if (w === 1440) {
      await page.goto('/security/users'); await page.waitForTimeout(1500);
      check('contraseña temporal: navegar por URL no la salta', await d.isVisible(), page.url());
      await d.getByLabel(/^Contraseña temporal/).fill(temp);
      await d.getByLabel(/^Contraseña nueva/).fill('<clave-de-prueba>');
      await d.getByLabel(/^Repite la contraseña nueva/).fill('<clave-de-prueba>');
      await d.getByRole('button', { name: 'Cambiar y continuar' }).click();
      await d.waitFor({ state: 'hidden' }); await page.waitForTimeout(1500);
      check('contraseña temporal: al cambiarla entra', !(await blank(page)) && (await page.locator('main table').count()) > 0, page.url());
    }
    await context.close();
  }
});

await run('salir', async () => {
  for (const w of [390, 1440]) {
    const s = await session(b, adminA(), { width: w, height: 844, tag: `out${w}` });
    const { page } = s;
    await goto(page, '/inventory/products');
    await s.context.setOffline(true); await page.waitForTimeout(800);
    const notice = page.getByText(/^Sin conexión a internet/);
    check(`aviso sin conexión @${w}`, await notice.isVisible(), ''); await shot(page, `offline-${w}`, false);
    await s.context.setOffline(false); await page.waitForTimeout(800);
    check(`aviso desaparece al volver @${w}`, (await notice.count()) === 0, '');
    if (w < 900) { await page.locator('header button').first().click(); await page.waitForTimeout(800); }
    const btn = page.getByRole('button', { name: 'Cerrar sesión' }).or(page.getByRole('link', { name: 'Cerrar sesión' })).last();
    const vp = await btn.boundingBox();
    check(`"Cerrar sesión" al pie del menú y a la vista @${w}`, !!vp && vp.y > 600 && vp.y + vp.height <= 844, JSON.stringify(vp));
    await shot(page, `menu-${w}`, false);
    await btn.click(); await page.waitForTimeout(500);
    const confirm = page.getByRole('dialog').getByRole('button', { name: /Cerrar sesión|Salir/ });
    if (await confirm.count() && page.url().indexOf('login') < 0) await confirm.click();
    await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    const v = await s.api('GET', '/auth/verify_token');
    check(`cerrar sesión desde el pie cierra la sesión @${w}`, v.status === 401, `verify_token=${v.status}`);
  }
});

await run('dev', async () => {
  for (const w of [360, 390, 768, 1440]) {
    const s = await session(b, adminA(), { width: w, height: 844, tag: `dev${w}` });
    const before = errors.length;
    await goto(s.page, '/dev/components'); await s.page.waitForTimeout(1500);
    const o = await overflow(s.page);
    check(`/dev/components @${w}`, !(await blank(s.page)) && errors.length === before && o.sw <= o.cw && (await s.page.getByText('Comercial Andina').count()) > 0, `${o.sw}/${o.cw} errores=${errors.length - before}`);
    await shot(s.page, `dev-${w}`);
  }
});

await run('oscuro', async () => {
  for (const w of [390, 1440]) {
    const s = await session(b, adminA(), { width: w, height: 844, tag: `dk${w}` });
    const { page } = s;
    await s.api('PUT', '/auth/update_theme_mode', { themeMode: 'dark' });
    await goto(page, '/inventory/products');
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if ((await bg()).includes('250')) { const t = page.locator('header button').nth((await page.locator('header button').count()) - 2); await t.click(); await page.waitForTimeout(800); }
    check(`modo oscuro activo @${w}`, !(await bg()).includes('250'), await bg());
    await shot(page, `dark-${w}-products`, false);
    await goto(page, '/billing/sales'); await shot(page, `dark-${w}-sales`, false);
    if (w < 900) { await page.getByRole('button', { name: /^Filtros/ }).click(); await page.getByRole('dialog', { name: 'Filtros' }).waitFor(); await page.waitForTimeout(600); await shot(page, `dark-${w}-panel`, false); await page.keyboard.press('Escape'); }
    else { await page.getByRole('combobox', { name: 'Filtrar por Estado' }).click(); await page.waitForTimeout(500); await shot(page, `dark-${w}-desplegable`, false); }
    await s.api('PUT', '/auth/update_theme_mode', { themeMode: 'light' });
  }
});
done(); await b.close();

```

### qa-scripts/perm.mjs

```js
import { randomUUID as id } from 'node:crypto';
import { launch, session, adminA, adminB, state, goto, shot, check, done } from './lib.mjs';
const P = 'QA-20261229-1340';
const K = () => ({ 'Idempotency-Key': id() });
const b = await launch();
const A = await session(b, adminA(), { tag: 'A' });
const list = async (s, u, d = {}) => (await s.api('POST', u, { rows: 100, first: 0, ...d })).body.results;
const PERMS = [1, 10, 20, 110, 120, 130, 200, 210, 220, 300, 310, 320, 410, 400, 500, 505, 510];
const stamp = Date.now() % 100000;
const pname = `${P} SoloVer ${stamp}`;
await A.api('POST', '/security/profiles/save_profile', { name: pname }, K());
const pro = (await list(A, '/security/profiles/pagination_profiles', { name: pname }))[0];
const r0 = await A.api('PUT', '/security/permissions/save_profile_permissions', { proId: pro.proId, perIds: PERMS }, K());
const r0b = r0.status === 404 ? await A.api('POST', '/security/permissions/save_profile_permissions', { proId: pro.proId, perIds: PERMS }, K()) : r0;
const email = `qa.solover.${stamp}@e2e.local`;
const u = await A.api('POST', '/security/users/save_user', { name: 'Qa', lastname: 'SoloVer', email, proId: pro.proId, password: '<clave-de-prueba>' }, K());
console.log('perfil', r0b.status, 'usuario', u.status);
for (const w of [390, 1440]) {
  const V = await session(b, { email, password: '<clave-de-prueba>' }, { width: w, height: 844, tag: `ver${w}` });
  for (const url of ['/security/users', '/security/profiles', '/admin/species', '/admin/breeds', '/admin/vaccines', '/admin/services', '/admin/municipalities', '/clinical/owners', '/clinical/pets', '/clinical/reminders', '/inventory/products', '/inventory/entries', '/inventory/movements', '/billing/sales']) {
    await goto(V.page, url); await V.page.waitForTimeout(500);
    const btn = await V.page.getByRole('button', { name: /^(Nuev[oa]\b|Cargar desde Excel|Revisar ahora|Configurar)/ }).allInnerTexts();
    const items = await V.page.locator(w < 900 ? 'main .MuiCard-root .MuiCardContent-root' : 'main tbody tr').count();
    check(`sin permiso de crear ${url} @${w}`, btn.length === 0 && items > 0, `botones=${JSON.stringify(btn)} registros=${items}`);
  }
  await shot(V.page, `sinpermiso-${w}`, false);
  if (w === 1440) {
    await goto(V.page, '/inventory/products'); await shot(V.page, `sinpermiso-productos`, false);
    for (const [u2, data] of [['/security/users/save_user', { name: 'x', lastname: 'y', email: `z${stamp}@e2e.local`, proId: pro.proId, password: '<clave-de-prueba>' }], ['/security/profiles/save_profile', { name: `${P} no` }], ['/admin/species/save_species', { name: `${P} no` }], ['/admin/breeds/save_breed', { name: 'no' }], ['/admin/vaccines/save_vaccine', { name: 'no' }], ['/admin/services/save_service', { name: 'no' }], ['/admin/municipalities/save_municipality', { name: 'no' }], ['/clinical/owners/save_owner', { documentType: 'CC', documentNumber: '1234567', name: 'no', mobile: '3001112233', consent: { method: 'PAPER_SIGNED' } }], ['/clinical/pets/save_pet', { name: 'no' }], ['/inventory/products/save_product', { name: 'no' }], ['/inventory/stockMovements/create_entry', {}], ['/billing/sales/save_sale', {}]]) {
      const r = await V.api('POST', u2, data, K()); check(`API crear sin permiso ${u2}`, r.status === 403, String(r.status));
    }
  }
}
// sin permiso de ver
const nv = `${P} Nada ${stamp}`;
await A.api('POST', '/security/profiles/save_profile', { name: nv }, K());
const pro2 = (await list(A, '/security/profiles/pagination_profiles', { name: nv }))[0];
const email2 = `qa.nada.${stamp}@e2e.local`;
await A.api('PUT', '/security/permissions/save_profile_permissions', { proId: pro2.proId, perIds: [1] }, K());
await A.api('POST', '/security/users/save_user', { name: 'Qa', lastname: 'Nada', email: email2, proId: pro2.proId, password: '<clave-de-prueba>' }, K());
const N = await session(b, { email: email2, password: '<clave-de-prueba>' }, { tag: 'nada' });
await goto(N.page, '/inventory/products');
check('sin permiso de ver: pantalla "Sin acceso" y fuera del menú', (await N.page.getByRole('heading', { name: 'Sin acceso' }).count()) > 0 && (await N.page.getByRole('link', { name: 'Productos' }).count()) === 0, '');
for (const u3 of ['/inventory/products/pagination_products', '/clinical/owners/pagination_owners', '/billing/sales/pagination_sales']) { const r = await N.api('POST', u3, { rows: 5, first: 0 }); check(`API listar sin permiso ${u3}`, r.status === 403, String(r.status)); }
// aislamiento
const B = await session(b, adminB(), { tag: 'B' });
const s = state();
const aOwners = await list(A, '/clinical/owners/pagination_owners'); const aPets = await list(A, '/clinical/pets/pagination_pets');
const aProducts = await list(A, '/inventory/products/pagination_products'); const aSales = await list(A, '/billing/sales/pagination_sales');
const aCash = await list(A, '/billing/cashSessions/pagination_cash_sessions'); const aEntries = await list(A, '/inventory/stockMovements/pagination_entries');
const CASES = [
  ['propietarios', '/clinical/owners/pagination_owners', { search: '77001122' }], ['mascotas', '/clinical/pets/pagination_pets', { search: 'Firulais' }],
  ['productos', '/inventory/products/pagination_products', { search: P }], ['ventas', '/billing/sales/pagination_sales', { search: P }],
  ['caja (useId de A)', '/billing/cashSessions/pagination_cash_sessions', { from: '2026-12-29', to: '2026-12-29' }],
  ['entradas', '/inventory/stockMovements/pagination_entries', { search: P }], ['movimientos (prdId de A)', '/inventory/stockMovements/pagination_movements', { prdId: aProducts[0].prdId }],
  ['recordatorios', '/clinical/reminders/pagination_reminders', { from: '2026-12-01', to: '2027-02-01' }], ['servicios', '/admin/services/pagination_services', { name: 'Consulta' }],
  ['usuarios', '/security/users/pagination_users', { name: 'Ana' }], ['perfiles', '/security/profiles/pagination_profiles', { name: P }]];
for (const [n, url, f] of CASES) {
  const inA = (await list(A, url, f)).length; const rb = await B.api('POST', url, { rows: 100, first: 0, ...f });
  check(`aislamiento ${n}`, rb.status === 200 && rb.body.results.length === 0 && inA > 0, `A=${inA} B=${rb.body?.results?.length} (${rb.status})`);
}
const vac = await list(B, '/admin/vaccines/pagination_vaccines', { name: 'Leucemia' });
check('aislamiento vacunas (la desactivada en A sigue activa en B)', vac.length === 1 && vac[0].staId === 1, JSON.stringify(vac.map((v) => v.staId)));
for (const [n, url] of [['propietario', `/clinical/owners/get_owner?ownId=${aOwners[0].ownId}`], ['mascota', `/clinical/pets/get_pet?petId=${aPets[0].petId}`], ['producto', `/inventory/products/get_product?prdId=${aProducts[0].prdId}`], ['venta', `/billing/sales/get_sale?salId=${aSales[0].salId}`], ['turno', `/billing/cashSessions/get_cash_session?cshId=${aCash[0].cshId}`], ['entrada', `/inventory/stockMovements/get_entry?senId=${aEntries[0].senId}`]]) {
  const r = await B.api('GET', url); check(`aislamiento id ajeno: ${n}`, r.status === 404, String(r.status));
}
for (const [url, label, term, empty] of [['/inventory/products', 'Nombre, código, marca o presentación', 'Meloxicam', 'Ningún producto']]) {
  await goto(B.page, url); await B.page.getByRole('textbox', { name: `Filtrar por ${label}` }).fill(term); await B.page.waitForTimeout(1200);
  check(`aislamiento en pantalla ${url}`, (await B.page.getByText(new RegExp(empty)).count()) > 0, ''); await shot(B.page, 'aislamiento-b-productos', false);
}
done(); await b.close();

```

### qa-scripts/extra.mjs

```js
import { launch, session, adminA, goto, shot, check, done } from './lib.mjs';
import { db } from './db.mjs';
const b = await launch();
const { page } = await session(b, adminA(), { tag: 'x' });
await goto(page, '/clinical/pets');
await page.getByRole('button', { name: 'Nueva mascota' }).first().click();
const form = page.getByRole('dialog', { name: 'Nueva mascota' });
await form.getByRole('radio').first().check(); await page.waitForTimeout(300);
if (!(await form.getByRole('group', { name: 'Fecha de nacimiento', exact: true }).getByRole('spinbutton').count())) await form.getByRole('radio', { name: /[Ff]echa/ }).first().check();
const g = form.getByRole('group', { name: 'Fecha de nacimiento', exact: true }).filter({ has: page.getByRole('spinbutton') });
await g.getByRole('spinbutton').first().click(); await page.keyboard.type('1503', { delay: 80 });
await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
const txt = (await g.innerText()).replace(/\s/g, '');
let sent = 0; page.on('request', (r) => { if (r.url().includes('save_pet')) sent++; });
await form.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(1200);
const errs = await form.locator('.Mui-error').allInnerTexts();
check('fecha a medio escribir en formulario: no se borra ni se guarda', /15\D*03/.test(txt) && sent === 0, `campo=${txt} envíos=${sent} errores=${JSON.stringify(errs.slice(-3))}`);
await shot(page, 'fecha-a-medias', false);
const c = await db();
const [rows] = await c.query("SELECT p.prd_name, p.prd_sale_price, (SELECT COUNT(*) FROM tbl_audit_log a WHERE CONCAT_WS('|', a.aud_id) IS NOT NULL) total FROM tbl_products p WHERE p.prd_name LIKE 'QA-20261229-1340 DEC%' ORDER BY p.prd_name").catch((e) => [[{ error: e.message }]]);
console.log(JSON.stringify(rows));
const [cols] = await c.query('SHOW COLUMNS FROM tbl_audit_log'); console.log(cols.map((x) => x.Field).join(' '));
await c.end(); done(); await b.close();

```

### qa-scripts/aud.mjs

```js
import { db } from './db.mjs';
const c = await db();
const [r] = await c.query("SELECT a.aud_entity, a.aud_operation, a.aud_field, a.aud_new_value FROM tbl_audit_log a JOIN tbl_products p ON p.prd_id=a.aud_record_id WHERE p.prd_name LIKE 'QA-20261229-1340 DEC 1-%' AND (a.aud_field IS NULL OR a.aud_field LIKE '%price%')");
console.log(JSON.stringify(r)); await c.end();

```
