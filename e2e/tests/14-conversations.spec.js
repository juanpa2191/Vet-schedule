// Bandeja de WhatsApp de la clínica A (ADR-0023), con el proveedor simulado: la administradora conecta el
// número en Datos de la clínica; en WhatsApp simula un mensaje del celular de la propietaria del archivo
// 02 (queda ligado a ella y a su mascota) y lo contesta (sale "Entregado"); simula un mensaje de un número
// desconocido, que aparece en "Sin identificar", y lo liga; cierra y reabre; un mensaje de hace dos días
// llega por el webhook firmado (como lo haría Meta) y la conversación queda con la ventana de 24 horas
// cerrada: la caja se bloquea y, ligada a la propietaria (que autorizó WhatsApp), sale la plantilla
// "Retomar la conversación"; la ficha del propietario lleva a su conversación; la bandeja en un celular
// (375 px); y la clínica B no ve nada de A (pantalla sin número y 404 por la API).
import { expect, test } from '@playwright/test';
import {
  dialog,
  expectToast,
  field,
  login,
  logout,
  openPage,
  pickOption,
  postWhatsappWebhook,
  readState,
  row,
  rowAction,
  shot,
  whatsappAppSecret,
  writeState
} from '../support/helpers.js';

test.describe.configure({ mode: 'serial' });

// Números de prueba (la clínica A es nueva en cada corrida, así que no chocan entre corridas).
const CLINIC_PHONE = '3205550101';
const UNKNOWN = { mobile: '3157770001', name: 'Pedro WhatsApp' };
const OLD = { waId: '573157770002', name: 'Marta Antigua' };

let page;
let state;
let replyText;
const ids = {};

test.beforeAll(async ({ browser }) => {
  state = readState();
  replyText = `Hola, sí: mañana a las 10 tenemos cita (${state.run}).`;
  page = await browser.newPage();
  await login(page, { email: state.clinics.a.admin.email, password: state.passwordA });
});

test.afterAll(async () => {
  await page?.close();
});

const panel = () => page.getByRole('region', { name: /^Conversación con / });
const item = (text) => page.getByTestId('conversation-item').filter({ hasText: text });
const bubble = (text) => panel().getByTestId('message-bubble').filter({ hasText: text });

/** Abre la bandeja y, si se da, la conversación por su id (?cnvId=). */
const openInbox = async (cnvId) => {
  await openPage(page, cnvId ? `/clinical/conversations?cnvId=${cnvId}` : '/clinical/conversations', 'WhatsApp');
};

/** Liga la conversación abierta al propietario de la clínica A del archivo 02. */
const linkToOwnerA = async () => {
  await panel().getByRole('button', { name: 'Ligar', exact: true }).click();
  const form = dialog(page, 'Ligar a un propietario');
  await pickOption(page, form, 'Propietario', state.ownerA.document, state.ownerA.name);
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Conversación ligada.');
  await expect(page.getByRole('region', { name: `Conversación con ${state.ownerA.name}` })).toBeVisible();
};

test('la administradora conecta el número simulado en Datos de la clínica', async () => {
  await openPage(page, '/admin/clinicSettings', 'Datos de la clínica');
  const section = page.getByTestId('whatsapp-settings');
  await expect(section.getByText('Sin conectar', { exact: true })).toBeVisible();
  await field(section, 'Número de WhatsApp de la clínica').fill(CLINIC_PHONE);
  await shot(page, '140-a-admin-whatsapp-conectar');
  await section.getByRole('button', { name: 'Conectar', exact: true }).click();
  await expectToast(page, 'WhatsApp conectado.');
  await expect(section.getByText('Conectado', { exact: true })).toBeVisible();
  await expect(section.getByText(`+57${CLINIC_PHONE}`)).toBeVisible();
  await expect(section.getByRole('button', { name: 'Desconectar', exact: true })).toBeVisible();
  await shot(page, '141-a-admin-whatsapp-conectado');
  // El id del número simulado es SIM-<cli_id> (lo usa la entrega del webhook más adelante).
  const settings = await page.request.get('/api/admin/clinicSettings/get_clinic_settings');
  expect(settings.status()).toBe(200);
  ids.cliId = (await settings.json()).cliId;
  expect(ids.cliId).toBeTruthy();
});

test('un mensaje del celular de la propietaria queda ligado a ella y a su mascota, y se contesta', async () => {
  await openInbox();
  await page.getByRole('button', { name: 'Simular mensaje del propietario' }).click();
  const form = dialog(page, 'Simular mensaje del propietario');
  await field(form, 'Celular del propietario').fill(state.ownerA.mobile);
  await field(form, 'Nombre en WhatsApp (opcional)').fill('Olguita');
  await field(form, 'Mensaje').fill(`Hola, ¿tienen cita mañana para ${state.petA.name}?`);
  await form.getByRole('button', { name: 'Simular', exact: true }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Mensaje simulado recibido.');

  const conversation = page.getByRole('region', { name: `Conversación con ${state.ownerA.name}` });
  await expect(conversation).toBeVisible();
  await expect(conversation.getByRole('link', { name: state.ownerA.name })).toBeVisible();
  await expect(conversation.getByRole('link', { name: state.petA.name })).toBeVisible();
  await expect(conversation.getByText(`+57${state.ownerA.mobile}`)).toBeVisible();
  await expect(bubble('¿tienen cita mañana').first()).toHaveAttribute('data-direction', 'IN');
  ids.ownerCnvId = new URL(page.url()).searchParams.get('cnvId');
  expect(ids.ownerCnvId).toBeTruthy();
  await expect(item(state.ownerA.name)).toBeVisible();

  await conversation.getByRole('textbox', { name: 'Mensaje' }).fill(replyText);
  await conversation.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expectToast(page, 'Mensaje enviado.');
  const reply = bubble(replyText);
  await expect(reply).toHaveAttribute('data-direction', 'OUT');
  // El simulado acepta y marca entregado (ADR-0023, decisión 10).
  await expect(reply.getByText('Entregado', { exact: true })).toBeVisible();
  await shot(page, '142-a-admin-whatsapp-conversacion-contestada');
});

test('un número desconocido queda en "Sin identificar" y se liga a un propietario', async () => {
  await page.getByRole('button', { name: 'Simular mensaje del propietario' }).click();
  const form = dialog(page, 'Simular mensaje del propietario');
  await field(form, 'Celular del propietario').fill(UNKNOWN.mobile);
  await field(form, 'Nombre en WhatsApp (opcional)').fill(UNKNOWN.name);
  await field(form, 'Mensaje').fill('Buenas, ¿a qué hora abren el sábado?');
  await form.getByRole('button', { name: 'Simular', exact: true }).click();
  await expect(form).toBeHidden();
  await expectToast(page, 'Mensaje simulado recibido.');
  await expect(page.getByRole('region', { name: `Conversación con ${UNKNOWN.name}` })).toBeVisible();
  await expect(panel().getByText('Sin identificar', { exact: true })).toBeVisible();
  ids.unknownCnvId = new URL(page.url()).searchParams.get('cnvId');

  await page.getByRole('tab', { name: 'Sin identificar (1)' }).click();
  await expect(item(UNKNOWN.name)).toBeVisible();
  await expect(item(state.ownerA.name)).toHaveCount(0);
  await shot(page, '143-a-admin-whatsapp-sin-identificar');

  await linkToOwnerA();
  await expect(page.getByRole('tab', { name: 'Sin identificar (0)' })).toBeVisible();
  await page.getByRole('tab', { name: /^Abiertas \(\d+\)$/ }).click();
});

test('cerrar y reabrir la conversación', async () => {
  await panel().getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expectToast(page, 'Conversación cerrada.');
  await expect(panel().getByText('Cerrada', { exact: true })).toBeVisible();
  await shot(page, '144-a-admin-whatsapp-cerrada');
  await panel().getByRole('button', { name: 'Reabrir', exact: true }).click();
  await expectToast(page, 'Conversación reabierta.');
  await expect(panel().getByRole('button', { name: 'Cerrar', exact: true })).toBeVisible();
  await expect(panel().getByText('Cerrada', { exact: true })).toHaveCount(0);
});

test('con la ventana de 24 horas cerrada solo sale la plantilla, y solo ligada a un propietario que autorizó WhatsApp', async () => {
  const secret = whatsappAppSecret();
  test.skip(!secret, 'Sin WHATSAPP_APP_SECRET (ni en el entorno ni en server/.env) no se puede firmar la entrega del webhook.');
  // Un mensaje de hace dos días entra por el webhook firmado, como lo entregaría Meta.
  const twoDaysAgo = String(Math.floor(Date.now() / 1000) - 2 * 24 * 60 * 60);
  const delivered = await postWhatsappWebhook(page.request, {
    messaging_product: 'whatsapp',
    metadata: { display_phone_number: `57${CLINIC_PHONE}`, phone_number_id: `SIM-${ids.cliId}` },
    contacts: [{ profile: { name: OLD.name }, wa_id: OLD.waId }],
    messages: [{ from: OLD.waId, id: `wamid.E2E-ANTIGUO-${state.run}`, timestamp: twoDaysAgo, type: 'text', text: { body: '¿Me pueden enviar la fórmula de nuevo?' } }]
  }, secret);
  expect(delivered.status()).toBe(200);

  await openInbox();
  await field(page, 'Buscar').fill(OLD.waId.slice(2));
  await item(OLD.name).click();
  await expect(page.getByRole('region', { name: `Conversación con ${OLD.name}` })).toBeVisible();
  const closedWindow = panel().getByTestId('window-closed');
  await expect(closedWindow).toBeVisible();
  await expect(closedWindow).toContainText('Pasaron más de 24 horas desde el último mensaje');
  await expect(closedWindow.getByRole('button', { name: 'Enviar plantilla' })).toBeDisabled();
  await expect(closedWindow.getByText('Liga la conversación a un propietario para enviarle la plantilla.')).toBeVisible();
  await expect(closedWindow.getByRole('textbox', { name: 'Mensaje' })).toBeDisabled();
  await shot(page, '145-a-admin-whatsapp-ventana-cerrada');

  await linkToOwnerA();
  const template = panel().getByTestId('window-closed').getByRole('button', { name: 'Enviar plantilla' });
  await expect(template).toBeEnabled();
  await template.click();
  await expectToast(page, 'Mensaje enviado.');
  const sent = bubble('sobre tu mensaje. Responde este mensaje para seguir hablando.');
  await expect(sent).toHaveAttribute('data-direction', 'OUT');
  await expect(sent.getByText('Plantilla', { exact: true })).toBeVisible();
  await expect(sent.getByText('Entregado', { exact: true })).toBeVisible();
  // La plantilla no abre la ventana: solo una respuesta del propietario lo hace.
  await expect(panel().getByTestId('window-closed')).toBeVisible();
  await shot(page, '146-a-admin-whatsapp-plantilla-enviada');
});

test('la ficha del propietario lleva a su conversación de WhatsApp', async () => {
  await openPage(page, '/clinical/owners', 'Propietarios');
  await rowAction(page, row(page, state.ownerA.name), 'Ver ficha');
  const detail = dialog(page, state.ownerA.name);
  const link = detail.getByRole('button', { name: 'Ver conversación de WhatsApp' });
  await expect(link).toBeVisible();
  await shot(page, '147-a-admin-ficha-con-whatsapp');
  await link.click();
  await page.waitForURL(/\/clinical\/conversations\?cnvId=/);
  await expect(page.getByRole('region', { name: `Conversación con ${state.ownerA.name}` })).toBeVisible();
});

test('en un celular (375 px) la lista y la conversación van en pantallas separadas', async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  try {
    await openInbox();
    await expect(page.getByRole('region', { name: 'Conversaciones', exact: true })).toBeVisible();
    await expect(item(state.ownerA.name).first()).toBeVisible();
    await shot(page, '148-a-admin-whatsapp-celular-listado');
    await openInbox(ids.ownerCnvId);
    await expect(bubble(replyText)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Conversaciones', exact: true })).toBeHidden();
    await shot(page, '149-a-admin-whatsapp-celular-conversacion');
    await page.getByRole('button', { name: 'Volver a las conversaciones' }).click();
    await expect(page.getByRole('region', { name: 'Conversaciones', exact: true })).toBeVisible();
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  writeState({ conversationsA: { ...ids } });
});

test('la clínica B no ve las conversaciones de la clínica A', async () => {
  await logout(page);
  await login(page, { email: state.clinics.b.admin.email, password: state.passwordB });
  await openInbox(ids.ownerCnvId);
  // B no tiene número ni conversaciones: la pantalla lleva a conectarlo y no muestra la de A.
  await expect(page.getByText('La clínica no tiene WhatsApp conectado.').first()).toBeVisible();
  await expect(page.getByText(replyText)).toHaveCount(0);
  await shot(page, '14a-b-admin-whatsapp-sin-acceso-a-a');
  const api = page.request;
  const list = await api.post('/api/clinical/conversations/pagination_conversations', { data: {} });
  expect(list.status()).toBe(200);
  expect((await list.json()).results).toEqual([]);
  for (const cnvId of [ids.ownerCnvId, ids.unknownCnvId]) {
    const detail = await api.get('/api/clinical/conversations/get_conversation', { params: { cnvId } });
    expect(detail.status()).toBe(404);
  }
});
