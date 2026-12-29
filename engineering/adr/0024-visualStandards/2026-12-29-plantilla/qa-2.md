# Reporte funcional qa-2

```text
Corrida     qa-2 · Tarea 5 (fallas 10 y 15 de qa-1), escenario 4 de qa-1 y regresión (sin commit)
Entorno     npm run qa (cliente 3002, API 4002) · BD bdveterinaria_qa (la de qa-1) · prefijo QA-20261229
Navegador   chrome-headless-shell (chromium 1255) con @playwright/test 1.66.1
Resultado   APROBADO
Escenarios  8 ✅ · 0 ❌ · 0 no ejecutados
```

Ajustes del entorno iguales a los de qa-1 (`API_RATE_LIMIT` alto, `FILES_DIR` en el scratchpad, recorrido sobre la copia de `e2e/`, sin diferencias con la del proyecto en `tests/` y `support/`). Los puertos 3001 y 4001 no se tocaron; se detuvo solo el árbol de procesos de `npm run qa`, por PID. Las pruebas propias usan la clínica A de qa-1 (`state-qa1.json`); el e2e creó clínicas nuevas.

Capturas: `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots/` (las de qa-1 quedaron en `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-out/shots-qa1/`).

## Escenarios

| # | Escenario | Esperado | Obtenido | |
| --- | --- | --- | --- | --- |
| 1a | Movimientos 1440: "Limpiar filtros" (falla 15) | Existe, deshabilitado sin filtros, limpia producto, tipo y fechas, sin tapar ni descuadrar | Un botón, deshabilitado sin filtros; con producto, tipo, desde, hasta y los cuatro a la vez restablece campos, petición y 15 filas; dentro de la última columna; tabla 1104/1104, página 1440/1440. Captura `mov-1440-con-filtros.png` mirada | ✅ |
| 1b | Los otros 15 listados a 1440 | Un solo botón y funciona | n=1 en los 16; "limpiar tras …" pasa en todos (ver notas de `desk.mjs`) | ✅ |
| 2a | Propietarios a 360 y 390: nombre largo sin y con autorización (falla 10) | Nombre por palabras, "Sin autorización" / "Autorizado", texto completo en "Ver detalle", sin scroll | Ninguna palabra partida (100 a 162 px, 2 a 4 líneas); textos correctos; 360/360 y 390/390. Capturas `m-own.png` miradas | ✅ |
| 2b | Propietarios a 1440 | Columna Autorización igual y sin repetir | Una sola columna "Autorización" con el texto completo | ✅ |
| 3 | Precio de venta 0.750 (valor esperado corregido) | Rechazado con aviso, nada guardado | 0 envíos, "Escribe un importe válido, con máximo dos decimales."; 0 filas por API y en `tbl_products` de `_qa` | ✅ |
| 4a | 16 listados a 390 (`lists.mjs`) | Tarjetas, un título, sin scroll | 64 comprobaciones, 0 fallas | ✅ |
| 4b | Filtros del teléfono | Cerrar no aplica; "Filtrar" y "Limpiar" funcionan | Movimientos y Propietarios a 360 y 390: 22/22; `mfilters.mjs` (ventas, caja, recordatorios, entradas, movimientos): 51/51 | ✅ |
| 4c | Recorrido e2e | Pasa | Se corrieron todos, 01 a 14 (incluyen propietarios 02, 04, 05, 07 y 14; inventario 06, 09 y 11; aislamiento 04, 13 y 14): 60/60 en 7,3 min | ✅ |

## Fallas

Ninguna en los escenarios pedidos.

## Errores de consola

- Municipios, filtro "Código DANE" con más de 5 caracteres: 400 (ya anotado en qa-1).
- En el e2e, las respuestas 403 (contraseña temporal) y 409 son las que el recorrido provoca.
- En el resto, ninguno.

## Observaciones fuera de los escenarios

- **Fecha cortada en el filtro de la tabla, 1440 px.** Con una fecha escrita, el campo "Desde"/"Hasta" del encabezado muestra `29/12/20`: faltan los dos últimos dígitos del año (contenido de 76 px en 60 px). Pasa en Movimientos, Entradas, Ventas, Caja y Recordatorios. Reproducir: abrir `/inventory/movements`, escribir 29/12/2026 en "Desde" y salir del campo. El valor enviado es correcto. No lo causa la Tarea 5 (el botón está en otra columna). Capturas `date-movements.png` y `mov-1440-con-filtros.png`.
- Propietarios a 360 px: en la tarjeta sin autorización el móvil se parte (`+57311222334` / `4`), porque la etiqueta ocupa el ancho (`own-360-sin-cerrada.png`).

## Notas sobre los scripts

- `desk.mjs`: 203 pasan, 3 fallan por el propio script, igual que en qa-1: el término "zzzzzz-no-existe" supera los 5 caracteres del código DANE, y toma "Ana Admi" (nombre y apellido juntos, que el servidor no busca) para los filtros de Usuarios. `retest.mjs` confirma los filtros por separado; su "usuarios limpiar" esperaba 2 filas y la clínica ya tiene 4.
- `lib.mjs`: `state()` acepta `QA_STATE` para seguir usando la clínica de qa-1 mientras corre el e2e.
- `desk.mjs`: se agregó la comprobación de un solo "Limpiar filtros" por listado.
- Sin cambios respecto de qa-1: `lists.mjs`, `lists_def.mjs`, `mfilters.mjs`, `retest.mjs`, `db.mjs`, `qa.config.js`, `run-e2e.sh` (ver [qa-1](qa-1.md), "Scripts").

## Scripts nuevos

En `C:/Users/PC/AppData/Local/Temp/claude/s/775540017117/scratchpad/qa-scripts/`. `s12.mjs` ejecutó el escenario 1 (su segunda parte se corrigió y se corrió como `s2.mjs`).

### s12.mjs

```js
import { randomUUID as id } from 'node:crypto';
import { launch, session, adminA, goto, shot, overflow, check, done } from './lib.mjs';
const b = await launch();
// --- 1. Movimientos 1440
const A = await session(b, adminA(), { width: 1440, height: 900, tag: 'mov' });
const { page } = A;
let last; page.on('request', (r) => { if (/pagination_movements/.test(r.url())) last = r.postDataJSON(); });
await goto(page, '/inventory/movements'); await page.waitForTimeout(800);
const clear = page.getByRole('button', { name: 'Limpiar filtros' });
const rows = () => page.locator('main tbody tr').count();
const settle = () => page.waitForTimeout(1200);
const n0 = await rows();
check('mov: un solo botón', (await clear.count()) === 1, `n=${await clear.count()}`);
check('mov: deshabilitado sin filtros', await clear.isDisabled(), `filas=${n0}`);
await shot(page, 'mov-1440-sin-filtros', false);
const geo = async () => { const tc = await page.locator('main .MuiTableContainer-root').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth })); const o = await overflow(page);
  const inside = await clear.evaluate((e) => { const r = e.getBoundingClientRect(); const td = e.closest('td').getBoundingClientRect(); return r.left >= td.left && r.right <= td.right + 0.5 && e.closest('td').cellIndex === e.closest('tr').cells.length - 1; });
  check('mov: botón dentro de la última columna, sin desbordes', inside && tc.sw <= tc.cw && o.sw <= o.cw, `tabla ${tc.sw}/${tc.cw} pagina ${o.sw}/${o.cw}`); };
await geo();
const pickFirst = async (label, nth = 0) => { await page.getByRole('combobox', { name: label }).click(); const o = page.getByRole('option').nth(nth); const t = await o.innerText(); await o.click(); await settle(); return t; };
const groups = () => page.locator('main thead tr').nth(1).getByRole('group');
const type = async (i, d) => { await groups().nth(i).getByRole('spinbutton').first().click(); await page.keyboard.type(d, { delay: 60 }); await page.keyboard.press('Tab'); await settle(); };
const state = async () => ({ combos: await page.locator('main thead [role="combobox"]').evaluateAll((l) => l.map((e) => (e.value ?? e.innerText ?? '').replace(/\u200b/g, '').trim())), dates: [(await groups().nth(0).innerText()).replace(/\s/g, ''), (await groups().nth(1).innerText()).replace(/\s/g, '')] });
const s0 = await state(); console.log('estado inicial', JSON.stringify(s0));
const cases = [
  ['producto', async () => pickFirst('Filtrar por Producto'), ['prdId']],
  ['tipo', async () => pickFirst('Filtrar por Movimiento'), ['type']],
  ['fecha desde', async () => type(0, '30122026'), ['from']],
  ['fecha hasta', async () => type(1, '28122026'), ['to']],
  ['todo a la vez', async () => { await pickFirst('Filtrar por Producto'); await pickFirst('Filtrar por Movimiento'); await type(0, '29122026'); await type(1, '29122026'); }, ['prdId', 'type', 'from', 'to']],
];
for (const [name, apply, keys] of cases) {
  await apply();
  const sent = keys.every((k) => last?.[k]); const before = await rows(); const enabled = await clear.isEnabled();
  check(`mov ${name}: filtra y habilita`, sent && enabled, `filas=${before}/${n0} req=${JSON.stringify(last)}`);
  if (name === 'todo a la vez') { await shot(page, 'mov-1440-con-filtros', false); await geo(); }
  await clear.click(); await settle();
  const s = await state();
  check(`mov ${name}: Limpiar restablece`, (await rows()) === n0 && !['prdId', 'type', 'from', 'to'].some((k) => last?.[k]) && JSON.stringify(s) === JSON.stringify(s0) && (await clear.isDisabled()), `filas=${await rows()} campos=${JSON.stringify(s)} req=${JSON.stringify(last)}`);
}
await shot(page, 'mov-1440-limpio', false);
// --- 2. Propietarios
const K = () => ({ 'Idempotency-Key': id() });
const find = async (q) => (await A.api('POST', '/clinical/owners/pagination_owners', { rows: 20, first: 0, search: q })).body.results;
const NAMES = [['María Fernanda Rodríguez Gutiérrez', '88110001', false], ['Alejandra Catalina Hernández Villamizar', '88110002', true]];
for (const [name, doc, auth] of NAMES) {
  if (!(await find(doc)).length) {
    const r = await A.api('POST', '/clinical/owners/save_owner', { documentType: 'CC', documentNumber: doc, name, mobile: '3005551111', consent: { method: 'PAPER_SIGNED', channels: auth ? { whatsapp: true, email: true, sms: true } : {} } }, K());
    console.log('crear', r.status, JSON.stringify(r.body).slice(0, 200));
    if (!auth) { const o = (await find(doc))[0]; const v = await A.api('PUT', '/clinical/owners/revoke_consent', { ownId: o.ownId, reason: 'Revocado por QA' }, K()); console.log('revocar', v.status); }
  }
  const o = (await find(doc))[0]; console.log('API', o.name, JSON.stringify(o.consent));
}
for (const width of [360, 390]) {
  const M = await session(b, adminA(), { width, height: 844, tag: `own${width}` });
  const p = M.page;
  await goto(p, '/clinical/owners'); await p.waitForTimeout(800);
  for (const [name, , auth] of NAMES) {
    const card = p.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ hasText: name }).first();
    const short = auth ? 'Autorizado' : 'Sin autorización';
    const full = auth ? /Vigente:/ : /Sin consentimiento vigente/;
    const before = await card.innerText();
    check(`${width} ${name}: texto corto sin el completo`, before.includes(short) && !full.test(before), before.replace(/\s*\n\s*/g, ' / '));
    const lines = await card.evaluate((c, name) => {
      const el = [...c.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent.trim() === name);
      const node = el.firstChild; const out = []; let i = 0;
      for (const w of name.split(' ')) { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + w.length); out.push({ w, rects: r.getClientRects().length, top: Math.round(r.getBoundingClientRect().top) }); i += w.length + 1; }
      return { width: Math.round(el.getBoundingClientRect().width), words: out };
    }, name);
    check(`${width} ${name}: nombre por palabras`, lines.words.every((w) => w.rects === 1), `ancho=${lines.width}px lineas=${new Set(lines.words.map((w) => w.top)).size}`);
    await card.scrollIntoViewIfNeeded(); await card.screenshot({ path: `../qa-out/shots/own-${width}-${auth ? 'con' : 'sin'}-cerrada.png` });
    await card.getByRole('button', { name: 'Ver detalle' }).click(); await p.waitForTimeout(600);
    const open = p.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ hasText: name }).first();
    const after = await open.innerText();
    check(`${width} ${name}: detalle con texto completo`, full.test(after) && /Autorización/.test(after), after.replace(/\s*\n\s*/g, ' / '));
    await open.screenshot({ path: `../qa-out/shots/own-${width}-${auth ? 'con' : 'sin'}-detalle.png` });
    const o = await overflow(p); check(`${width} ${name}: sin scroll horizontal`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
    await open.getByRole('button', { name: 'Ocultar detalle' }).click(); await p.waitForTimeout(400);
  }
  await shot(p, `own-${width}-lista`);
  await M.context.close();
}
await goto(page, '/clinical/owners'); await page.waitForTimeout(800);
const heads = await page.locator('main thead tr').first().locator('th').allInnerTexts();
check('1440 columnas: Autorización una sola vez', heads.filter((h) => h.trim() === 'Autorización').length === 1 && heads.filter(Boolean).join('|').startsWith('Nombre|Documento|Móvil|Mascotas|Autorización'), JSON.stringify(heads));
for (const [name, , auth] of NAMES) { const t = await page.getByRole('row').filter({ hasText: name }).innerText(); check(`1440 ${name}: texto completo en tabla`, auth ? /Vigente:/.test(t) : /Sin consentimiento vigente/.test(t), t.replace(/\s+/g, ' ')); }
await shot(page, 'own-1440', false);
done(); await b.close();
```

### s2.mjs

```js
import { randomUUID as id } from 'node:crypto';
import { launch, session, adminA, goto, shot, overflow, check, done } from './lib.mjs';
const b = await launch();
const A = await session(b, adminA(), { width: 1440, height: 900, tag: 'own' });
const { page } = A;
// --- 2. Propietarios
const K = () => ({ 'Idempotency-Key': id() });
const find = async (q) => (await A.api('POST', '/clinical/owners/pagination_owners', { rows: 20, first: 0, search: q })).body.results;
const NAMES = [['María Fernanda Rodríguez Gutiérrez', '88110001', false], ['Alejandra Catalina Hernández Villamizar', '88110002', true]];
for (const [name, doc, auth] of NAMES) {
  if (!(await find(doc)).length) {
    const r = await A.api('POST', '/clinical/owners/save_owner', { documentType: 'CC', documentNumber: doc, name, mobile: '3005551111', consent: { method: 'PAPER_SIGNED', channels: auth ? { whatsapp: true, email: true, sms: true } : {} } }, K());
    console.log('crear', r.status, JSON.stringify(r.body).slice(0, 200));
    if (!auth) { const o = (await find(doc))[0]; const v = await A.api('PUT', '/clinical/owners/revoke_consent', { ownId: o.ownId, reason: 'Revocado por QA' }, K()); console.log('revocar', v.status); }
  }
  const o = (await find(doc))[0]; console.log('API', o.name, JSON.stringify(o.consent));
}
for (const width of [360, 390]) {
  const M = await session(b, adminA(), { width, height: 844, tag: `own${width}` });
  const p = M.page;
  await goto(p, '/clinical/owners'); await p.waitForTimeout(800);
  for (const [name, , auth] of NAMES) {
    const card = p.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ hasText: name }).first();
    const short = auth ? 'Autorizado' : 'Sin autorización';
    const full = auth ? /Vigente:/ : /Sin consentimiento vigente/;
    const before = await card.innerText();
    check(`${width} ${name}: texto corto sin el completo`, before.includes(short) && !full.test(before), before.replace(/\s*\n\s*/g, ' / '));
    const lines = await card.evaluate((c, name) => {
      const w_ = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let node; while ((node = w_.nextNode()) && !node.textContent.includes(name));
      const el = node.parentElement; const out = []; let i = node.textContent.indexOf(name);
      for (const w of name.split(' ')) { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + w.length); out.push({ w, rects: r.getClientRects().length, top: Math.round(r.getBoundingClientRect().top) }); i += w.length + 1; }
      return { width: Math.round(el.getBoundingClientRect().width), words: out };
    }, name);
    check(`${width} ${name}: nombre por palabras`, lines.words.every((w) => w.rects === 1), `ancho=${lines.width}px lineas=${new Set(lines.words.map((w) => w.top)).size}`);
    await card.scrollIntoViewIfNeeded(); await card.screenshot({ path: `../qa-out/shots/own-${width}-${auth ? 'con' : 'sin'}-cerrada.png` });
    await card.getByRole('button', { name: 'Ver detalle' }).click(); await p.waitForTimeout(600);
    const open = p.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ hasText: name }).first();
    const after = await open.innerText();
    check(`${width} ${name}: detalle con texto completo`, full.test(after) && /Autorización/.test(after), after.replace(/\s*\n\s*/g, ' / '));
    await open.screenshot({ path: `../qa-out/shots/own-${width}-${auth ? 'con' : 'sin'}-detalle.png` });
    const o = await overflow(p); check(`${width} ${name}: sin scroll horizontal`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
    await open.getByRole('button', { name: 'Ocultar detalle' }).click(); await p.waitForTimeout(400);
  }
  await shot(p, `own-${width}-lista`);
  await M.context.close();
}
await goto(page, '/clinical/owners'); await page.waitForTimeout(800);
const heads = await page.locator('main thead tr').first().locator('th').allInnerTexts();
check('1440 columnas: Autorización una sola vez', heads.filter((h) => h.trim() === 'Autorización').length === 1 && heads.filter(Boolean).join('|').startsWith('Nombre|Documento|Móvil|Mascotas|Autorización'), JSON.stringify(heads));
for (const [name, , auth] of NAMES) { const t = await page.getByRole('row').filter({ hasText: name }).first().innerText(); check(`1440 ${name}: texto completo en tabla`, auth ? /Vigente:/.test(t) : /Sin consentimiento vigente/.test(t), t.replace(/\s+/g, ' ')); }
await shot(page, 'own-1440', false);
done(); await b.close();
```

### s3.mjs

```js
import { launch, session, adminA, goto, shot, check, done } from './lib.mjs';
const b = await launch();
const A = await session(b, adminA(), { tag: 'dec' });
const { page } = A;
const field = (s, l) => s.getByLabel(new RegExp(`^${l.replace(/[()]/g, '\\$&')}(\\s*\\*)?$`));
const PRICE = 'Precio de venta con IVA (opcional)';
const name = `QA-20261229-qa2 DEC ${Date.now() % 100000}`;
await goto(page, '/inventory/products');
await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
const form = page.getByRole('dialog', { name: 'Nuevo producto' });
const c = form.getByRole('combobox', { name: 'Tipo', exact: true }); await c.click(); await c.fill('Producto de venta'); await page.getByRole('option').filter({ hasText: 'Producto de venta' }).first().click();
await field(form, 'Nombre').fill(name);
const f = field(form, PRICE); await f.click(); await page.keyboard.type('0.750', { delay: 80 }); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
let sent = 0; page.on('request', (r) => { if (r.url().includes('save_product')) sent++; });
await form.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(1500);
const errs = await form.locator('.Mui-error').allInnerTexts();
await shot(page, 'dec-0750', false);
check('0.750 se rechaza con aviso', sent === 0 && errs.join(' ').includes('máximo dos decimales') && (await form.isVisible()), `campo="${await f.inputValue()}" envíos=${sent} errores=${JSON.stringify(errs)}`);
const r = await A.api('POST', '/inventory/products/pagination_products', { rows: 10, first: 0, search: name });
check('no se guardó nada (API)', r.status === 200 && r.body.results.length === 0, `${r.status} filas=${r.body.results.length}`);
const { db } = await import('./db.mjs'); const q = await db();
const [[x]] = await q.query('SELECT COUNT(*) n FROM tbl_products WHERE prd_name = ?', [name]); await q.end();
check('no se guardó nada (BD _qa)', Number(x.n) === 0, `filas=${x.n}`);
done(); await b.close();
```

### mf2.mjs

```js
import { launch, session, adminA, goto, shot, overflow, check, done } from './lib.mjs';
const b = await launch();
for (const width of [360, 390]) {
  const { page, context } = await session(b, adminA(), { width, height: 844, tag: `mf2-${width}` });
  let reqs = []; page.on('request', (r) => { if (/\/pagination_/.test(r.url())) reqs.push(r.postDataJSON()); });
  const cards = () => page.locator('main .MuiCard-root:not(:has(.MuiCard-root))').filter({ has: page.getByRole('button', { name: /Ver detalle/ }) }).count();
  const sheet = page.getByRole('dialog', { name: 'Filtros' });
  const wait = () => page.waitForTimeout(1200);
  const open = async () => { await page.getByRole('button', { name: /^Filtros/ }).click(); await sheet.waitFor(); await page.waitForTimeout(400); };
  const apply = async () => { reqs = []; await sheet.getByRole('button', { name: 'Filtrar' }).click(); await sheet.waitFor({ state: 'hidden' }); await wait(); };
  const limpiar = async () => { reqs = []; await page.getByRole('button', { name: 'Limpiar', exact: true }).click(); await wait(); };
  // Propietarios
  await goto(page, '/clinical/owners'); await wait();
  const n0 = await cards(); const input = () => sheet.getByRole('textbox', { name: /Documento, nombre o móvil/ });
  await open(); await input().fill('88110002'); await wait(); await sheet.getByRole('button', { name: 'Cerrar' }).click(); await wait();
  check(`${width} propietarios: cerrar no aplica`, (await cards()) === n0, `${await cards()}/${n0}`);
  await open(); check(`${width} propietarios: reabrir sin lo no aplicado`, (await input().inputValue()) === '', await input().inputValue());
  await input().fill('88110002'); await apply();
  check(`${width} propietarios: Filtrar aplica`, (await cards()) === 1 && reqs.at(-1)?.search === '88110002', `${await cards()}`);
  await shot(page, `mf2-${width}-owners`, false);
  await limpiar(); check(`${width} propietarios: Limpiar`, (await cards()) === n0, `${await cards()}/${n0}`);
  // Movimientos: producto y tipo
  await goto(page, '/inventory/movements'); await wait();
  const m0 = await cards();
  for (const [label, key] of [['Producto', 'prdId'], ['Movimiento', 'type']]) {
    const pick = async () => { await sheet.getByRole('combobox', { name: new RegExp(label) }).click(); await page.getByRole('option').first().click(); };
    await open(); await pick(); await wait(); await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' }); await wait();
    check(`${width} movimientos ${label}: cerrar no aplica`, (await cards()) === m0, `${await cards()}/${m0}`);
    await open(); await pick(); await apply();
    check(`${width} movimientos ${label}: Filtrar aplica`, !!reqs.at(-1)?.[key] && (await cards()) >= 1 && (await cards()) < m0, `${await cards()}/${m0} ${key}=${!!reqs.at(-1)?.[key]}`);
    await limpiar(); check(`${width} movimientos ${label}: Limpiar`, (await cards()) === m0 && !reqs.at(-1)?.[key], `${await cards()}/${m0}`);
  }
  const o = await overflow(page); check(`${width} scroll`, o.sw <= o.cw, `${o.sw}/${o.cw}`);
  await context.close();
}
done(); await b.close();
```

### dates.mjs

```js
import { launch, session, adminA, goto, shot, done } from './lib.mjs';
const b = await launch();
const { page } = await session(b, adminA(), { width: 1440, height: 900, tag: 'dt' });
for (const u of ['/inventory/movements', '/inventory/entries', '/billing/sales', '/billing/cashSessions', '/clinical/reminders']) {
  await goto(page, u);
  const g = page.locator('main thead tr').nth(1).getByRole('group').first();
  await g.getByRole('spinbutton').first().click(); await page.keyboard.type('29122026', { delay: 60 }); await page.keyboard.press('Tab'); await page.mouse.click(5, 890); await page.waitForTimeout(900);
  const m = await g.evaluate((e) => { const year = e.querySelectorAll('[role="spinbutton"]')[2]; let box = year.parentElement; while (box !== e && getComputedStyle(box).overflowX === 'visible') box = box.parentElement;
    return { yearRight: year.getBoundingClientRect().right, boxRight: box.getBoundingClientRect().right, sw: box.scrollWidth, cw: box.clientWidth, text: e.innerText.replace(/\s/g, '') }; });
  console.log(u, JSON.stringify(m));
  await g.locator('xpath=..').screenshot({ path: `../qa-out/shots/date-${u.split('/').pop()}.png` });
}
done(); await b.close();
```

### mont2.mjs

```js
import fs from 'node:fs'; import path from 'node:path';
import { launch, SHOTS } from './lib.mjs';
const b = await launch(); const p = await b.newPage({ viewport: { width: 800, height: 300 } });
const img = (n, w) => `<figure style="margin:4px"><figcaption style="font:bold 12px sans-serif;background:#ff0">${n}</figcaption><img ${w ? `style="width:${w}px"` : ''} src="data:image/png;base64,${fs.readFileSync(path.join(SHOTS, n + '.png')).toString('base64')}"></figure>`;
await p.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;align-items:flex-start;background:#888">${['360', '390'].flatMap((w) => ['sin-cerrada', 'con-cerrada', 'sin-detalle', 'con-detalle'].map((s) => img(`own-${w}-${s}`))).join('')}</body>`);
await p.screenshot({ path: path.join(SHOTS, 'm-own.png'), fullPage: true }); await b.close();
```
