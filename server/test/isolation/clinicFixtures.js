// Datos de las pruebas de aislamiento, creados por la API como lo haría cada clínica: la plataforma da
// de alta la clínica y su primer administrador, y ese administrador registra datos en cada módulo.
// Así cada fila nace con el cli_id que pone el servidor, nunca uno escrito a mano en la BD.
import { createHmac, randomUUID } from "node:crypto";
import { nitCheckDigit } from "../../src/common/utils/taxId.utils.js";
import { isColombianHoliday } from "../../src/common/utils/colombianHolidays.utils.js";
import { expectStatus } from "./httpClient.js";

export const NEW_ADMIN_PASSWORD = "Clinica12345";
export const VET_PASSWORD = "Veterinario123";

/** PNG de 1×1 píxel: una firma válida para save_user_signature (usersTerms.js reconoce la cabecera). */
export const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** Archivos mínimos reconocibles por su cabecera (attachmentsTerms.js): una foto JPEG, un PNG y un PDF. */
export const TINY_JPEG = { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]), name: "herida.jpg", type: "image/jpeg" };
export const TINY_PNG_FILE = { bytes: Buffer.from(TINY_PNG.split(",")[1], "base64"), name: "perfil.png", type: "image/png" };
export const TINY_PDF = { bytes: Buffer.from("%PDF-1.4\n%%EOF\n"), name: "laboratorio.pdf", type: "application/pdf" };

/** "AAAA-MM-DD" de hace `days` días (UTC). */
export const dateOnlyDaysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/**
 * El siguiente día hábil (lunes a viernes, sin festivos de Colombia) desde mañana, a la hora UTC dada:
 * 15:00 UTC son las 10:00 en Bogotá. Cae dentro del horario inicial de toda clínica (ADR-0019).
 */
export const tomorrowAtUtc = (hour, minute = 0) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  while ([0, 6].includes(date.getUTCDay()) || isColombianHoliday(date.toISOString().slice(0, 10))) date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
};

/** "AAAA-MM-DD" dentro de `days` días (UTC). */
export const dateOnlyDaysAhead = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export const plusMinutes = (iso, minutes) => new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();

const nit = (base) => `${base}-${nitCheckDigit(base)}`;

/** Datos de una clínica válidos para create_clinic / save_clinic_settings (clinicSettings.validation.js). */
export const clinicBody = (label, taxBase) => ({
  name: `Clínica ${label}`,
  taxId: nit(taxBase),
  address: `Calle ${label} # 1-23`,
  city: "Medellín",
  phone: "+57 604 1234567",
  email: `contacto.${label.toLowerCase().replace(/\W+/g, "")}@aislamiento.test`,
  timezone: "America/Bogota",
});

/** La plataforma crea la clínica: devuelve { cliId, adminEmail, temporaryPassword }. */
export const createClinicThroughPlatform = async (platform, label, taxBase) => {
  const res = await platform.post(
    "/platform/clinics/create_clinic",
    {
      ...clinicBody(label, taxBase),
      adminName: "Admin",
      adminLastname: `Clínica ${label}`,
      adminEmail: `admin.${label.toLowerCase()}@aislamiento.test`,
    },
    { idempotencyKey: true }
  );
  const body = expectStatus(res, 201, `crear la clínica ${label}`);
  return { cliId: body.cliId, adminEmail: body.adminEmail, temporaryPassword: body.temporaryPassword };
};

const created = (res, what) => expectStatus(res, [200, 201], what);

/**
 * Entrega firmada al webhook de WhatsApp (ADR-0023), como la haría Meta: cuerpo crudo y
 * X-Hub-Signature-256 con WHATSAPP_APP_SECRET. Con `signed: false` va sin firma. Fetch directo: no pasa
 * por el tarro de cookies ni cuenta en el límite general de /api (el webhook tiene el suyo).
 */
export const postWhatsappWebhook = async (baseUrl, value, { signed = true, field = "messages" } = {}) => {
  const raw = Buffer.from(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field, value }] }] }));
  const headers = { "Content-Type": "application/json" };
  if (signed) headers["X-Hub-Signature-256"] = `sha256=${createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(raw).digest("hex")}`;
  const res = await fetch(new URL("/api/app/whatsappWebhook", baseUrl), { method: "POST", headers, body: raw });
  return { status: res.status, body: await res.json().catch(() => null) };
};

/** Mensajes de WhatsApp de un número para el webhook (`value` de Meta). */
export const whatsappInbound = (phoneNumberId, { from, id, name = null, ...message }) => ({
  messaging_product: "whatsapp",
  metadata: { display_phone_number: "573000000000", phone_number_id: phoneNumberId },
  contacts: [{ profile: { name }, wa_id: from }],
  messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), ...message }],
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * El administrador de una clínica (ya con su contraseña definitiva) registra un dato en cada módulo.
 * Devuelve los ids, las claves de idempotencia que usó y los ids de lo que la clínica trae de base.
 */
export const seedClinicData = async (client, label) => {
  const tag = label.toLowerCase();
  const keys = {};
  const key = (name) => {
    keys[name] = randomUUID();
    return keys[name];
  };

  // Administrador: su tarjeta profesional le permite cerrar registros clínicos (DOM-09).
  const session = expectStatus(await client.get("/auth/verify_token"), 200, `sesión de ${label}`).user;
  created(
    await client.post("/security/users/save_user", {
      useId: session.useId,
      name: session.name,
      lastname: session.lastname,
      email: session.email,
      proId: session.proId,
      professionalCard: `TP-${label}-ADM`,
    }),
    `tarjeta profesional del administrador de ${label}`
  );

  const profiles = expectStatus(await client.get("/security/profiles/get_profiles_select"), 200, `perfiles de ${label}`);
  const vetProfile = profiles.find((profile) => profile.label === "Veterinario");
  if (!vetProfile) throw new Error(`La clínica ${label} no recibió el perfil base Veterinario: ${JSON.stringify(profiles)}`);

  // El mismo documento en las dos clínicas: el documento es único por clínica, no en toda la base.
  const owner = created(
    await client.post(
      "/clinical/owners/save_owner",
      { documentType: "CC", documentNumber: "10203040", name: `Propietario ${label}`, mobile: "3001234567", consent: { method: "PAPER_SIGNED" } },
      { idempotencyKey: key("owner") }
    ),
    `propietario de ${label}`
  );

  const pet = created(
    await client.post(
      "/clinical/pets/save_pet",
      { ownId: owner.ownId, name: `Firulais ${label}`, speciesOther: "Canino", sex: "M", approxYears: 3 },
      { idempotencyKey: key("pet") }
    ),
    `mascota de ${label}`
  );

  const vet = created(
    await client.post(
      "/security/users/save_user",
      {
        name: "Vet",
        lastname: `Clínica ${label}`,
        email: `vet.${tag}@aislamiento.test`,
        proId: vetProfile.value,
        professionalCard: `TP-${label}-001`,
        password: VET_PASSWORD,
      },
      { idempotencyKey: key("user") }
    ),
    `veterinario de ${label}`
  );

  // El mismo nombre en las dos clínicas: los perfiles son de cada clínica (ADR-0015, decisión 5).
  const profile = created(
    await client.post("/security/profiles/save_profile", { name: "Recepción", description: `Perfil de prueba de ${label}` }, { idempotencyKey: key("profile") }),
    `perfil de ${label}`
  );

  const vaccine = created(
    await client.post("/admin/vaccines/save_vaccine", { name: "Rabia aislamiento", boosterDays: 365 }, { idempotencyKey: key("vaccine") }),
    `vacuna de ${label}`
  );

  const openConsultation = created(
    await client.post("/clinical/consultations/save_consultation", { petId: pet.petId, reason: `Consulta abierta de ${label}` }, { idempotencyKey: key("consultation") }),
    `consulta abierta de ${label}`
  );

  // Consulta cerrada con peso: alimenta la curva de peso (get_pet_weight_history).
  const closedConsultation = created(
    await client.post(
      "/clinical/consultations/save_consultation",
      { petId: pet.petId, reason: `Control de peso de ${label}`, weightKg: 12.5, presumptiveDiagnosis: "Paciente sano" },
      { idempotencyKey: key("closedConsultation") }
    ),
    `consulta para cerrar de ${label}`
  );
  created(await client.put("/clinical/consultations/close_consultation", { clrId: closedConsultation.clrId }), `cerrar la consulta de ${label}`);

  // Vacunación cerrada: alimenta el carnet (get_pet_vaccinations).
  const vaccination = created(
    await client.post(
      "/clinical/vaccinations/save_vaccination",
      // Próxima dosis en 5 días: la revisión de recordatorios de abajo crea su aviso (ADR-0018).
      { petId: pet.petId, vaccineId: vaccine.vcnId, lot: `L-${label}-1`, nextDoseDate: dateOnlyDaysAhead(5) },
      { idempotencyKey: key("vaccination") }
    ),
    `vacunación de ${label}`
  );
  created(await client.put("/clinical/vaccinations/close_vaccination", { clrId: vaccination.clrId }), `cerrar la vacunación de ${label}`);

  const prescription = created(
    await client.post(
      "/clinical/prescriptions/save_prescription",
      {
        petId: pet.petId,
        consultationId: openConsultation.clrId,
        diagnosis: `Otitis de ${label}`,
        items: [{ drug: "Amoxicilina", dose: "250 mg", frequency: "cada 12 horas", duration: "7 días" }],
      },
      { idempotencyKey: key("prescription") }
    ),
    `fórmula de ${label}`
  );

  const start = tomorrowAtUtc(15);
  const appointment = created(
    await client.post(
      "/clinical/appointments/save_appointment",
      { petId: pet.petId, vetId: vet.useId, type: "CONSULTATION", start, end: plusMinutes(start, 30), reason: `Revisión de ${label}` },
      { idempotencyKey: key("appointment") }
    ),
    `cita de ${label}`
  );
  // Sala de espera (ADR-0022): una llegada sin cita, en sala y urgente (no depende del horario ni del día).
  const walkIn = created(
    await client.post(
      "/clinical/appointments/walk_in_appointment",
      { petId: pet.petId, vetId: vet.useId, type: "CONSULTATION", reason: `Sin cita de ${label}`, urgent: true },
      { idempotencyKey: key("walkIn") }
    ),
    `llegada sin cita de ${label}`
  );

  // Horario (ADR-0019): un cierre de la clínica y una ausencia del veterinario, lejos de la cita.
  const closure = created(
    await client.post("/clinical/schedules/create_closure", { date: dateOnlyDaysAhead(90), reason: `Inventario de ${label}` }, { idempotencyKey: key("closure") }),
    `cierre de ${label}`
  );
  const absenceStart = new Date(Date.now() + 120 * 86_400_000);
  const absence = created(
    await client.post(
      "/clinical/schedules/create_absence",
      { vetId: vet.useId, start: absenceStart.toISOString(), end: new Date(absenceStart.getTime() + 3 * 86_400_000).toISOString(), reason: `Vacaciones de ${label}` },
      { idempotencyKey: key("absence") }
    ),
    `ausencia de ${label}`
  );

  // Inventario (ADR-0016): un medicamento con una entrada y una salida, y una vacuna ligada al catálogo
  // de la clínica con su lote (después de la vacunación de arriba, que no usa lote del inventario).
  const product = created(
    await client.post("/inventory/products/save_product", { name: `Amoxicilina ${label}`, type: "MEDICATION", unit: "TABLET", minStock: "2" }, { idempotencyKey: key("product") }),
    `producto de ${label}`
  );
  const vaccineProduct = created(
    await client.post("/inventory/products/save_product", { name: `Vacuna rabia ${label}`, type: "VACCINE", unit: "DOSE", vaccineId: vaccine.vcnId }, { idempotencyKey: key("vaccineProduct") }),
    `producto vacuna de ${label}`
  );
  const entry = created(
    await client.post(
      "/inventory/stockMovements/create_entry",
      {
        date: dateOnlyDaysAgo(1),
        supplier: `Proveedor ${label}`,
        invoiceNumber: `F-${label}`,
        lines: [
          { prdId: product.prdId, lotNumber: `L-${label}`, expiryDate: dateOnlyDaysAhead(365), quantity: "10", unitCost: "1500" },
          { prdId: vaccineProduct.prdId, lotNumber: `V-${label}`, expiryDate: dateOnlyDaysAhead(365), quantity: "5" },
        ],
      },
      { idempotencyKey: key("entry") }
    ),
    `entrada de ${label}`
  );
  const productDetail = expectStatus(await client.get("/inventory/products/get_product", { prdId: product.prdId }), 200, `producto de ${label}`);
  const vaccineProductDetail = expectStatus(await client.get("/inventory/products/get_product", { prdId: vaccineProduct.prdId }), 200, `vacuna de ${label}`);
  const pltId = productDetail.lots[0].pltId;
  created(
    await client.post("/inventory/stockMovements/create_exit", { prdId: product.prdId, pltId, type: "INTERNAL_USE", quantity: "1" }, { idempotencyKey: key("exit") }),
    `salida de ${label}`
  );

  // Desparasitación (ADR-0021): interna, con el lote del medicamento, cerrada (descuenta 1) y con próxima
  // fecha en 5 días, para que la revisión de recordatorios cree su aviso.
  const deworming = created(
    await client.post(
      "/clinical/dewormings/save_deworming",
      { petId: pet.petId, type: "INTERNAL", lotId: pltId, quantity: "1", route: "ORAL", nextDate: dateOnlyDaysAhead(5) },
      { idempotencyKey: key("deworming") }
    ),
    `desparasitación de ${label}`
  );
  created(await client.put("/clinical/dewormings/close_deworming", { clrId: deworming.clrId }), `cerrar la desparasitación de ${label}`);

  // Caja (ADR-0017): un servicio, un turno abierto, una venta pagada con la consulta cerrada y el
  // producto, su nota crédito de devolución y un borrador abierto.
  const service = created(
    await client.post("/admin/services/save_service", { name: `Consulta ${label}`, price: "50000", vat: "EXCLUDED", attention: "CONSULTATION" }, { idempotencyKey: key("service") }),
    `servicio de ${label}`
  );
  const cashSession = created(await client.post("/billing/cashSessions/open_cash_session", { openingAmount: "100000" }, { idempotencyKey: key("cash") }), `turno de caja de ${label}`);
  const sale = created(
    await client.post(
      "/billing/sales/save_sale",
      {
        buyerType: "OWNER",
        ownId: owner.ownId,
        petId: pet.petId,
        lines: [
          { kind: "SERVICE", svcId: service.svcId, quantity: "1", clrId: closedConsultation.clrId },
          { kind: "PRODUCT", prdId: product.prdId, quantity: "1", unitPrice: "3000" },
        ],
      },
      { idempotencyKey: key("sale") }
    ),
    `venta de ${label}`
  );
  const paid = expectStatus(
    await client.put("/billing/sales/confirm_sale", { salId: sale.salId, payments: [{ method: "CASH", amount: "60000" }] }, { idempotencyKey: key("confirm") }),
    200,
    `cobrar la venta de ${label}`
  );
  const saleDetail = expectStatus(await client.get("/billing/sales/get_sale", { salId: sale.salId }), 200, `venta de ${label}`);
  const productLine = saleDetail.lines.find((line) => line.kind === "PRODUCT");
  const creditNote = created(
    await client.post(
      "/billing/creditNotes/create_credit_note",
      { salId: sale.salId, concept: "RETURN", reason: `Devolución de ${label}`, refundMethod: "CASH", lines: [{ slnId: productLine.slnId, restock: true }] },
      { idempotencyKey: key("creditNote") }
    ),
    `nota crédito de ${label}`
  );
  const draftSale = created(
    await client.post("/billing/sales/save_sale", { buyerType: "FINAL_CONSUMER", lines: [{ kind: "SERVICE", svcId: service.svcId, quantity: "1" }] }, { idempotencyKey: key("draftSale") }),
    `borrador de venta de ${label}`
  );

  // Recordatorios (ADR-0018): configuración, prueba de envío, activar y una revisión que crea el aviso
  // de la próxima dosis de la vacunación de arriba.
  const reminderSettings = { enabled: false, emailEnabled: false, whatsappEnabled: true, preferredChannel: "WHATSAPP", appointmentHours: 24, vaccineDays: 7, windowStart: "06:00", windowEnd: "22:00" };
  created(await client.put("/clinical/reminders/save_settings", reminderSettings), `configuración de recordatorios de ${label}`);
  const reminderTest = created(await client.post("/clinical/reminders/send_test", { channel: "WHATSAPP" }), `prueba de recordatorios de ${label}`);
  if (!reminderTest.ok) throw new Error(`La prueba de recordatorios de ${label} no salió: ${reminderTest.message}`);
  created(await client.put("/clinical/reminders/save_settings", { ...reminderSettings, enabled: true }), `activar recordatorios de ${label}`);
  created(await client.post("/clinical/reminders/run_now", {}), `revisar recordatorios de ${label}`);
  const reminders = expectStatus(await client.post("/clinical/reminders/pagination_reminders", { type: "VACCINE_DUE" }), 200, `recordatorios de ${label}`);
  if (!reminders.results.length) throw new Error(`La revisión de recordatorios de ${label} no creó el aviso de la vacuna.`);

  const dewormingReminders = expectStatus(await client.post("/clinical/reminders/pagination_reminders", { type: "DEWORMING_DUE" }), 200, `recordatorios de desparasitación de ${label}`);
  if (!dewormingReminders.results.length) throw new Error(`La revisión de recordatorios de ${label} no creó el aviso de la desparasitación.`);

  // Adjuntos (ADR-0020): una foto en la consulta cerrada, un PDF solo en la mascota y la foto de perfil.
  const attachment = created(
    await client.upload("POST", "/clinical/attachments/upload_attachment", { petId: pet.petId, clrId: closedConsultation.clrId, category: "PHOTO", title: `Herida ${label}` }, TINY_JPEG, {
      idempotencyKey: key("attachment"),
    }),
    `adjunto de la consulta de ${label}`
  );
  const petAttachment = created(
    await client.upload("POST", "/clinical/attachments/upload_attachment", { petId: pet.petId, category: "LAB" }, TINY_PDF, { idempotencyKey: key("petAttachment") }),
    `adjunto de la mascota de ${label}`
  );
  const petPhoto = created(
    await client.upload("PUT", "/clinical/pets/save_pet_photo", { petId: pet.petId }, TINY_PNG_FILE, { idempotencyKey: key("petPhoto") }),
    `foto de la mascota de ${label}`
  );

  // Bandeja de WhatsApp (ADR-0023): número simulado; un mensaje del celular del propietario (queda ligado a
  // él y a su única mascota), la respuesta, y una foto de un número desconocido entregada por el webhook.
  const { cliId } = expectStatus(await client.get("/admin/clinicSettings/get_clinic_settings"), 200, `datos de ${label}`);
  created(await client.post("/clinical/conversations/connect_account", { displayPhone: label === "A" ? "3001110001" : "3001110002" }), `conectar WhatsApp de ${label}`);
  const whatsappIn = created(
    await client.post("/clinical/conversations/simulate_inbound", { from: "3001234567", name: `WhatsApp ${label}`, text: `Hola, soy el propietario de ${label}` }),
    `mensaje simulado de ${label}`
  );
  const whatsappReply = created(
    await client.post("/clinical/conversations/send_message", { cnvId: whatsappIn.cnvId, text: `Respuesta de la clínica ${label}` }, { idempotencyKey: key("whatsappReply") }),
    `respuesta de WhatsApp de ${label}`
  );
  if (whatsappReply.state !== "DELIVERED") throw new Error(`La respuesta de WhatsApp de ${label} no salió: ${JSON.stringify(whatsappReply)}`);
  const mainConversation = expectStatus(await client.get("/clinical/conversations/get_conversation", { cnvId: whatsappIn.cnvId }), 200, `conversación de ${label}`);
  const photo = await postWhatsappWebhook(
    client.baseUrl,
    whatsappInbound(`SIM-${cliId}`, { from: label === "A" ? "573151110001" : "573151110002", id: `wamid.FOTO-${label}-${randomUUID()}`, name: `Desconocido ${label}`, type: "image", image: { id: "media-foto", mime_type: "image/png", caption: `Foto de ${label}` } })
  );
  if (photo.status !== 200) throw new Error(`El webhook de ${label} respondió ${photo.status}.`);
  const unidentified = expectStatus(await client.post("/clinical/conversations/pagination_conversations", { tab: "unidentified" }), 200, `conversaciones sin identificar de ${label}`);
  const fileCnvId = unidentified.results[0]?.cnvId;
  if (!fileCnvId) throw new Error(`La foto del webhook de ${label} no creó la conversación.`);
  // La descarga corre después de responder al webhook: espera a que el archivo quede en el mensaje.
  let fileMessage = null;
  for (let attempt = 0; attempt < 10 && !fileMessage; attempt += 1) {
    if (attempt) await sleep(100);
    const detail = expectStatus(await client.get("/clinical/conversations/get_conversation", { cnvId: fileCnvId }), 200, `conversación de la foto de ${label}`);
    fileMessage = detail.messages.find((message) => message.file);
  }
  if (!fileMessage) throw new Error(`La foto del webhook de ${label} no se descargó.`);

  const vaccines = expectStatus(await client.get("/admin/vaccines/get_vaccines_select"), 200, `vacunas de ${label}`);
  const adminProfile = profiles.find((item) => item.value === session.proId);

  return {
    label,
    keys,
    adminUseId: session.useId,
    adminProId: adminProfile.value,
    vetProId: vetProfile.value,
    ownId: owner.ownId,
    petId: pet.petId,
    petRecordNumber: pet.recordNumber,
    vetUseId: vet.useId,
    proId: profile.proId,
    vcnId: vaccine.vcnId,
    consultationId: openConsultation.clrId,
    closedConsultationId: closedConsultation.clrId,
    vaccinationId: vaccination.clrId,
    dewormingId: deworming.clrId,
    prescriptionId: prescription.clrId,
    prescriptionNumber: prescription.number,
    aptId: appointment.aptId,
    walkInAptId: walkIn.aptId,
    cclId: closure.cclId,
    vabId: absence.vabId,
    prdId: product.prdId,
    pltId,
    senId: entry.senId,
    vaccineProductId: vaccineProduct.prdId,
    vaccineLotId: vaccineProductDetail.lots[0].pltId,
    svcId: service.svcId,
    cshId: cashSession.cshId,
    salId: sale.salId,
    saleNumber: paid.number,
    slnId: productLine.slnId,
    cntId: creditNote.cntId,
    draftSalId: draftSale.salId,
    remId: reminders.results[0].remId,
    dewormingRemId: dewormingReminders.results[0].remId,
    attId: attachment.attId,
    petAttId: petAttachment.attId,
    photoAttId: petPhoto.attId,
    cnvId: whatsappIn.cnvId,
    cnvOwnerLinked: mainConversation.ownId === owner.ownId && mainConversation.petId === pet.petId,
    inCmsId: mainConversation.messages.find((message) => message.direction === "IN")?.cmsId,
    replyCmsId: whatsappReply.cmsId,
    fileCnvId,
    fileCmsId: fileMessage.cmsId,
    // Lo que la clínica trae de base al crearse (perfiles y vacunas), también suyo.
    baseProfileIds: profiles.map((item) => item.value),
    baseVaccineIds: vaccines.map((item) => item.value),
  };
};

/** Todos los ids de una clínica, para buscarlos en las respuestas de la otra. */
export const allIdsOf = (clinic) => [
  ...new Set(
    [
      clinic.cliId,
      clinic.adminUseId,
      clinic.adminProId,
      clinic.vetProId,
      clinic.ownId,
      clinic.petId,
      clinic.vetUseId,
      clinic.proId,
      clinic.vcnId,
      clinic.consultationId,
      clinic.closedConsultationId,
      clinic.vaccinationId,
      clinic.dewormingId,
      clinic.prescriptionId,
      clinic.aptId,
      clinic.walkInAptId,
      clinic.cclId,
      clinic.vabId,
      clinic.prdId,
      clinic.pltId,
      clinic.senId,
      clinic.vaccineProductId,
      clinic.vaccineLotId,
      clinic.svcId,
      clinic.cshId,
      clinic.salId,
      clinic.slnId,
      clinic.cntId,
      clinic.draftSalId,
      clinic.remId,
      clinic.dewormingRemId,
      clinic.attId,
      clinic.petAttId,
      clinic.photoAttId,
      clinic.cnvId,
      clinic.inCmsId,
      clinic.replyCmsId,
      clinic.fileCnvId,
      clinic.fileCmsId,
      ...clinic.baseProfileIds,
      ...clinic.baseVaccineIds,
    ].filter(Boolean)
  ),
];
