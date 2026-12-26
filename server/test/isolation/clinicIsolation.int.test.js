// Aislamiento entre clínicas contra MySQL real (ADR-0015, decisión 3): un usuario de la clínica A nunca
// lee ni escribe datos de la clínica B. Todo pasa por la API, con la app real, las cookies de sesión y el
// filtro central de clínica (clinicScope.service.js), como en producción.
//
// Corre con `npm run test:isolation` y DATABASE_URL de una base dedicada (se borra en cada corrida).
import { readdirSync } from "node:fs";
import ExcelJS from "exceljs";
import { startTestServer } from "./testServer.js";
import { createClient, describeResponse, expectStatus, totalRequests } from "./httpClient.js";
import {
  NEW_ADMIN_PASSWORD,
  TINY_PNG,
  allIdsOf,
  clinicBody,
  postWhatsappWebhook,
  whatsappInbound,
  createClinicThroughPlatform,
  TINY_JPEG,
  TINY_PNG_FILE,
  dateOnlyDaysAgo,
  dateOnlyDaysAhead,
  plusMinutes,
  seedClinicData,
  tomorrowAtUtc,
} from "./clinicFixtures.js";

const ITEMS = [{ drug: "Ibuprofeno", dose: "100 mg", frequency: "cada 8 horas", duration: "3 días" }];

let server;
let platform;
const clients = {};
const clinics = {};
const firstLogin = {};

/** Ids de `ids` que aparecen en la respuesta. */
const leakedIds = (body, ids) => {
  const text = JSON.stringify(body);
  return ids.filter((id) => text.includes(id));
};

/** Rango de la agenda que cubre la cita de mañana. */
const agendaRange = () => ({ from: new Date(Date.now() - 86_400_000).toISOString(), to: new Date(Date.now() + 7 * 86_400_000).toISOString() });

/** Primer ingreso del administrador de una clínica nueva: contraseña temporal → 403 → cambio → 200. */
const activateClinicAdmin = async (label, created) => {
  const client = createClient(server.baseUrl, `administrador ${label}`);
  const login = await client.login(created.adminEmail, created.temporaryPassword);
  const session = await client.get("/auth/verify_token");
  const beforeChange = await client.post("/clinical/owners/pagination_owners", {});
  const change = await client.put("/auth/update_password", { currentPassword: created.temporaryPassword, newPassword: NEW_ADMIN_PASSWORD });
  const afterChange = await client.post("/clinical/owners/pagination_owners", {});
  firstLogin[label] = {
    login: login.status,
    mustChangePassword: session.body?.user?.mustChangePassword,
    beforeChange: beforeChange.status,
    change: change.status,
    afterChange: afterChange.status,
  };
  return client;
};

beforeAll(async () => {
  server = await startTestServer();
  platform = createClient(server.baseUrl, "plataforma");
  expectStatus(await platform.login(process.env.SEED_PLATFORM_EMAIL, process.env.SEED_PLATFORM_PASSWORD), 200, "login de la plataforma");

  const createdA = await createClinicThroughPlatform(platform, "A", "900111222");
  const createdB = await createClinicThroughPlatform(platform, "B", "900333444");

  clients.A = await activateClinicAdmin("A", createdA);
  clients.B = await activateClinicAdmin("B", createdB);

  clinics.A = { ...(await seedClinicData(clients.A, "A")), cliId: createdA.cliId, adminEmail: createdA.adminEmail };
  clinics.B = { ...(await seedClinicData(clients.B, "B")), cliId: createdB.cliId, adminEmail: createdB.adminEmail };
});

afterAll(async () => {
  await server?.close();
});

describe("Alta de clínicas por la plataforma", () => {
  test.each(["A", "B"])("el primer administrador de %s entra con la contraseña temporal y no usa rutas de negocio hasta cambiarla", (label) => {
    expect(firstLogin[label]).toEqual({ login: 200, mustChangePassword: true, beforeChange: 403, change: 200, afterChange: 200 });
  });

  test("los consecutivos son de cada clínica: la primera mascota y la primera fórmula de cada una son la número 1", () => {
    expect([clinics.A.petRecordNumber, clinics.B.petRecordNumber]).toEqual([1, 1]);
    expect([clinics.A.prescriptionNumber, clinics.B.prescriptionNumber]).toEqual([1, 1]);
  });

  test("cada clínica recibe perfiles y vacunas base propios, con ids distintos", () => {
    expect(leakedIds(clinics.A.baseProfileIds, clinics.B.baseProfileIds)).toEqual([]);
    expect(leakedIds(clinics.A.baseVaccineIds, clinics.B.baseVaccineIds)).toEqual([]);
    expect(clinics.A.baseVaccineIds.length).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------------------------
// Listados y selectores. `call(client, X)` lista como `client` usando los ids de la clínica X en los
// filtros; `own` son los ids de X que el listado debe traer cuando lo pide la propia X.
// ---------------------------------------------------------------------------------------------
const LISTS = [
  { name: "propietarios", call: (c) => c.post("/clinical/owners/pagination_owners", {}), own: ["ownId"] },
  { name: "selector de propietarios", call: (c) => c.get("/clinical/owners/get_owners_select"), own: ["ownId"] },
  { name: "mascotas", call: (c) => c.post("/clinical/pets/pagination_pets", {}), own: ["petId", "ownId"] },
  {
    name: "historia clínica",
    call: (c) => c.post("/clinical/clinicalRecords/pagination_clinical_records", {}),
    own: ["consultationId", "closedConsultationId", "vaccinationId", "prescriptionId", "dewormingId"],
  },
  { name: "mis registros abiertos", call: (c) => c.get("/clinical/clinicalRecords/get_my_open_clinical_records"), own: ["consultationId", "prescriptionId"] },
  { name: "selector de veterinarios", call: (c) => c.get("/clinical/clinicalRecords/get_vets_select"), own: ["vetUseId", "adminUseId"] },
  { name: "agenda", call: (c) => c.get("/clinical/appointments/get_appointments", agendaRange()), own: ["aptId", "walkInAptId"] },
  { name: "sala de espera", call: (c) => c.get("/clinical/appointments/list_waiting_room"), own: ["walkInAptId"] },
  { name: "horario de la clínica", call: (c) => c.get("/clinical/schedules/get_clinic_hours"), own: [] },
  { name: "cierres de la clínica", call: (c) => c.get("/clinical/schedules/list_closures"), own: ["cclId"] },
  { name: "citas fuera de horario", call: (c) => c.get("/clinical/schedules/list_out_of_schedule"), own: [] },
  { name: "festivos", call: (c) => c.get("/clinical/schedules/get_holidays"), own: [] },
  { name: "usuarios", call: (c) => c.post("/security/users/pagination_users", {}), own: ["vetUseId", "adminUseId"] },
  { name: "perfiles", call: (c) => c.post("/security/profiles/pagination_profiles", {}), own: ["proId", "vetProId", "adminProId"] },
  { name: "selector de perfiles", call: (c) => c.get("/security/profiles/get_profiles_select"), own: ["proId", "vetProId"] },
  { name: "vacunas de la clínica", call: (c) => c.post("/admin/vaccines/pagination_vaccines", {}), own: ["vcnId"] },
  { name: "selector de vacunas", call: (c) => c.get("/admin/vaccines/get_vaccines_select"), own: ["vcnId"] },
  { name: "datos de la clínica", call: (c) => c.get("/admin/clinicSettings/get_clinic_settings"), own: ["cliId"] },
  { name: "menú", call: (c) => c.get("/app/get_menu"), own: [] },
  { name: "productos del inventario", call: (c) => c.post("/inventory/products/pagination_products", {}), own: ["prdId", "vaccineProductId"] },
  { name: "selector de productos", call: (c) => c.get("/inventory/products/get_products_select"), own: ["prdId", "vaccineProductId"] },
  { name: "alertas del inventario", call: (c) => c.get("/inventory/products/get_inventory_alerts"), own: [] },
  { name: "entradas de compra", call: (c) => c.post("/inventory/stockMovements/pagination_entries", {}), own: ["senId"] },
  { name: "movimientos del inventario", call: (c) => c.post("/inventory/stockMovements/pagination_movements", {}), own: ["prdId", "pltId", "senId"] },
  { name: "servicios", call: (c) => c.post("/admin/services/pagination_services", {}), own: ["svcId"] },
  { name: "selector de servicios", call: (c) => c.get("/admin/services/get_services_select"), own: ["svcId"] },
  { name: "ventas", call: (c) => c.post("/billing/sales/pagination_sales", {}), own: ["salId", "draftSalId"] },
  { name: "turnos de caja", call: (c) => c.post("/billing/cashSessions/pagination_cash_sessions", {}), own: ["cshId"] },
  { name: "mi turno de caja", call: (c) => c.get("/billing/cashSessions/get_my_cash_session"), own: ["cshId"] },
  { name: "configuración de facturación", call: (c) => c.get("/billing/billingSettings/get_billing_settings"), own: [] },
  { name: "avisos de facturación electrónica", call: (c) => c.get("/billing/electronicDocuments/get_document_alerts"), own: [] },
  // Con los ids de X en los filtros: a la otra clínica no le deben abrir nada.
  { name: "ventas filtradas por propietario", call: (c, X) => c.post("/billing/sales/pagination_sales", { ownId: X.ownId }), own: ["salId"] },
  { name: "atenciones por cobrar del propietario", call: (c, X) => c.get("/billing/sales/pending_charges", { ownId: X.ownId }), own: ["vaccinationId", "dewormingId"] },
  { name: "curva de peso de la mascota", call: (c, X) => c.get("/clinical/consultations/get_pet_weight_history", { petId: X.petId }), own: ["closedConsultationId"] },
  { name: "carnet de vacunas de la mascota", call: (c, X) => c.get("/clinical/vaccinations/get_pet_vaccinations", { petId: X.petId }), own: ["vaccinationId"] },
  { name: "desparasitaciones de la mascota", call: (c, X) => c.get("/clinical/dewormings/get_pet_dewormings", { petId: X.petId }), own: ["dewormingId"] },
  { name: "lotes para desparasitar", call: (c) => c.get("/clinical/dewormings/get_deworming_lots"), own: ["pltId"] },
  { name: "recordatorios de desparasitación", call: (c) => c.post("/clinical/reminders/pagination_reminders", { type: "DEWORMING_DUE" }), own: ["dewormingRemId"] },
  { name: "próximas citas de la mascota", call: (c, X) => c.get("/clinical/appointments/get_pet_upcoming_appointments", { petId: X.petId }), own: ["aptId"] },
  { name: "consultas de origen de una fórmula", call: (c, X) => c.get("/clinical/prescriptions/get_prescription_origins", { petId: X.petId }), own: ["consultationId"] },
  {
    name: "historia clínica filtrada por mascota",
    call: (c, X) => c.post("/clinical/clinicalRecords/pagination_clinical_records", { petId: X.petId }),
    own: ["consultationId", "vaccinationId", "prescriptionId", "dewormingId"],
  },
  { name: "mascotas filtradas por propietario", call: (c, X) => c.post("/clinical/pets/pagination_pets", { ownId: X.ownId }), own: ["petId"] },
  { name: "agenda filtrada por veterinario", call: (c, X) => c.get("/clinical/appointments/get_appointments", { ...agendaRange(), vetId: X.vetUseId }), own: ["aptId"] },
  { name: "sala de espera filtrada por veterinario", call: (c, X) => c.get("/clinical/appointments/list_waiting_room", { vetId: X.vetUseId }), own: ["walkInAptId"] },
  { name: "horario y ausencias del veterinario", call: (c, X) => c.get("/clinical/schedules/get_vet_schedule", { vetId: X.vetUseId }), own: ["vetUseId", "vabId"] },
  {
    name: "horas libres del veterinario",
    call: (c, X) => c.get("/clinical/schedules/list_free_slots", { vetId: X.vetUseId, date: tomorrowAtUtc(15).slice(0, 10), minutes: 30 }),
    own: [],
  },
  { name: "agenda filtrada por mascota", call: (c, X) => c.get("/clinical/appointments/get_appointments", { ...agendaRange(), petId: X.petId }), own: ["aptId"] },
  { name: "usuarios filtrados por perfil", call: (c, X) => c.post("/security/users/pagination_users", { proId: X.vetProId }), own: ["vetUseId"] },
  { name: "perfiles filtrados por id", call: (c, X) => c.post("/security/profiles/pagination_profiles", { proId: X.proId }), own: ["proId"] },
  { name: "selector de propietarios con includeId", call: (c, X) => c.get("/clinical/owners/get_owners_select", { includeId: X.ownId }), own: ["ownId"] },
  { name: "selector de perfiles con includeId", call: (c, X) => c.get("/security/profiles/get_profiles_select", { includeId: X.proId }), own: ["proId"] },
  { name: "movimientos filtrados por producto", call: (c, X) => c.post("/inventory/stockMovements/pagination_movements", { prdId: X.prdId }), own: ["prdId", "pltId"] },
  { name: "selector de productos con includeId", call: (c, X) => c.get("/inventory/products/get_products_select", { includeId: X.prdId }), own: ["prdId"] },
  { name: "lotes del inventario de una vacuna", call: (c, X) => c.get("/clinical/vaccinations/get_vaccination_lots", { vaccineId: X.vcnId }), own: ["vaccineLotId"] },
  { name: "selector de vacunas con includeId", call: (c, X) => c.get("/admin/vaccines/get_vaccines_select", { includeId: X.vcnId }), own: ["vcnId"] },
  { name: "recordatorios", call: (c) => c.post("/clinical/reminders/pagination_reminders", {}), own: ["remId"] },
  { name: "recordatorios de la mascota", call: (c, X) => c.get("/clinical/reminders/list_source_reminders", { petId: X.petId }), own: ["remId"] },
  { name: "recordatorios de la cita", call: (c, X) => c.get("/clinical/reminders/list_source_reminders", { aptId: X.aptId }), own: [] },
  { name: "recordatorios fallidos recientes", call: (c) => c.get("/clinical/reminders/recent_failed"), own: [] },
  { name: "configuración de recordatorios", call: (c) => c.get("/clinical/reminders/get_settings"), own: [] },
  // Adjuntos (ADR-0020)
  { name: "adjuntos de la mascota", call: (c, X) => c.get("/clinical/attachments/list_attachments", { petId: X.petId }), own: ["attId", "petAttId"] },
  { name: "adjuntos del registro", call: (c, X) => c.get("/clinical/attachments/list_attachments", { petId: X.petId, clrId: X.closedConsultationId }), own: ["attId"] },
  {
    name: "fotos de perfil de la mascota, con las anuladas",
    call: (c, X) => c.get("/clinical/attachments/list_attachments", { petId: X.petId, category: "PET_PHOTO", includeVoided: true }),
    own: ["photoAttId"],
  },
  // Bandeja de WhatsApp (ADR-0023)
  { name: "conversaciones de WhatsApp", call: (c) => c.post("/clinical/conversations/pagination_conversations", {}), own: ["cnvId", "fileCnvId", "ownId", "petId"] },
  { name: "conversaciones sin identificar", call: (c) => c.post("/clinical/conversations/pagination_conversations", { tab: "unidentified" }), own: ["fileCnvId"] },
  {
    name: "conversaciones buscando el propietario",
    call: (c, X) => c.post("/clinical/conversations/pagination_conversations", { search: `Propietario ${X.label}` }),
    own: ["cnvId"],
  },
  { name: "no leídos de WhatsApp", call: (c) => c.get("/clinical/conversations/unread_count"), own: [] },
  { name: "cuenta de WhatsApp", call: (c) => c.get("/clinical/conversations/get_account"), own: [] },
  { name: "usuarios para asignar una conversación", call: (c) => c.get("/clinical/conversations/get_assignees_select"), own: ["adminUseId", "vetUseId"] },
];

describe("Control positivo: cada clínica ve lo suyo", () => {
  const cases = LISTS.filter((list) => list.own.length > 0).flatMap((list) => ["A", "B"].map((label) => [list.name, label, list]));
  test.each(cases)("%s: la clínica %s ve sus propios datos", async (_name, label, list) => {
    const res = await list.call(clients[label], clinics[label]);
    expectStatus(res, 200, `${list.name} como ${label}`);
    const expected = list.own.map((key) => clinics[label][key]);
    expect(leakedIds(res.body, expected)).toEqual(expected);
  });
});

describe("Listados y selectores: una clínica nunca ve ids de la otra", () => {
  const cases = LISTS.flatMap((list) =>
    [
      ["A", "B"],
      ["B", "A"],
    ].map(([viewer, other]) => [list.name, viewer, other, list])
  );
  test.each(cases)("%s: la clínica %s no ve nada de %s, ni filtrando por sus ids", async (_name, viewer, other, list) => {
    const res = await list.call(clients[viewer], clinics[other]);
    expect([200, 404]).toContain(res.status);
    expect(leakedIds(res.body, allIdsOf(clinics[other]))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Detalle por id. `ownStatus`: lo que responde a la propia clínica (control positivo).
// ---------------------------------------------------------------------------------------------
const DETAILS = [
  { name: "propietario", call: (c, X) => c.get("/clinical/owners/get_owner", { ownId: X.ownId }) },
  { name: "mascota", call: (c, X) => c.get("/clinical/pets/get_pet", { petId: X.petId }) },
  { name: "registro clínico (consulta)", call: (c, X) => c.get("/clinical/clinicalRecords/get_clinical_record", { clrId: X.consultationId }) },
  { name: "registro clínico (vacunación)", call: (c, X) => c.get("/clinical/clinicalRecords/get_clinical_record", { clrId: X.vaccinationId }) },
  { name: "registro clínico (fórmula)", call: (c, X) => c.get("/clinical/clinicalRecords/get_clinical_record", { clrId: X.prescriptionId }) },
  { name: "registro clínico (desparasitación)", call: (c, X) => c.get("/clinical/clinicalRecords/get_clinical_record", { clrId: X.dewormingId }) },
  { name: "desparasitación", call: (c, X) => c.get("/clinical/dewormings/get_deworming", { clrId: X.dewormingId }) },
  { name: "consulta abierta", call: (c, X) => c.get("/clinical/consultations/get_consultation", { clrId: X.consultationId }) },
  { name: "consulta cerrada", call: (c, X) => c.get("/clinical/consultations/get_consultation", { clrId: X.closedConsultationId }) },
  { name: "vacunación", call: (c, X) => c.get("/clinical/vaccinations/get_vaccination", { clrId: X.vaccinationId }) },
  { name: "fórmula", call: (c, X) => c.get("/clinical/prescriptions/get_prescription", { clrId: X.prescriptionId }) },
  // La fórmula está abierta: a su clínica le responde 409 (solo se imprime cerrada); a la otra, 404.
  { name: "PDF de la fórmula", call: (c, X) => c.get("/clinical/prescriptions/get_prescription_pdf", { clrId: X.prescriptionId }), ownStatus: 409 },
  { name: "cita", call: (c, X) => c.get("/clinical/appointments/get_appointment", { aptId: X.aptId }) },
  { name: "llegada sin cita", call: (c, X) => c.get("/clinical/appointments/get_appointment", { aptId: X.walkInAptId }) },
  { name: "horario del veterinario", call: (c, X) => c.get("/clinical/schedules/get_vet_schedule", { vetId: X.vetUseId }) },
  { name: "próxima dosis sugerida de una vacuna", call: (c, X) => c.get("/clinical/vaccinations/preview_next_dose", { vaccineId: X.vcnId }) },
  { name: "vacuna del catálogo", call: (c, X) => c.get("/admin/vaccines/get_vaccine", { vcnId: X.vcnId }) },
  { name: "producto del inventario", call: (c, X) => c.get("/inventory/products/get_product", { prdId: X.prdId }) },
  { name: "entrada de compra", call: (c, X) => c.get("/inventory/stockMovements/get_entry", { senId: X.senId }) },
  { name: "servicio", call: (c, X) => c.get("/admin/services/get_service", { svcId: X.svcId }) },
  { name: "venta pagada", call: (c, X) => c.get("/billing/sales/get_sale", { salId: X.salId }) },
  { name: "borrador de venta", call: (c, X) => c.get("/billing/sales/get_sale", { salId: X.draftSalId }) },
  // PDF: ownStatus lo deja fuera de la comparación antes/después (la fecha de creación del PDF cambia).
  { name: "recibo de caja en PDF", call: (c, X) => c.get("/billing/sales/get_receipt_pdf", { salId: X.salId }), ownStatus: 200 },
  { name: "turno de caja", call: (c, X) => c.get("/billing/cashSessions/get_cash_session", { cshId: X.cshId }) },
  { name: "PDF del turno de caja", call: (c, X) => c.get("/billing/cashSessions/get_cash_session_pdf", { cshId: X.cshId }), ownStatus: 200 },
  { name: "carnet de vacunas en PDF", call: (c, X) => c.get("/clinical/vaccinations/get_vaccination_card_pdf", { petId: X.petId }), ownStatus: 200 },
  // Archivos (ADR-0020): el archivo de B no se lee desde A, ni el adjunto ni la foto de su mascota.
  { name: "archivo de un adjunto del registro", call: (c, X) => c.get("/clinical/attachments/get_attachment_file", { attId: X.attId }), ownStatus: 200 },
  { name: "archivo de un adjunto de la mascota", call: (c, X) => c.get("/clinical/attachments/get_attachment_file", { attId: X.petAttId, download: true }), ownStatus: 200 },
  { name: "foto de la mascota (archivo)", call: (c, X) => c.get("/clinical/attachments/get_attachment_file", { attId: X.photoAttId }), ownStatus: 200 },
  { name: "foto de la mascota", call: (c, X) => c.get("/clinical/pets/get_pet_photo", { petId: X.petId }), ownStatus: 200 },
  // Bandeja de WhatsApp (ADR-0023)
  { name: "conversación de WhatsApp", call: (c, X) => c.get("/clinical/conversations/get_conversation", { cnvId: X.cnvId }) },
  { name: "conversación de WhatsApp sin identificar", call: (c, X) => c.get("/clinical/conversations/get_conversation", { cnvId: X.fileCnvId }) },
  { name: "conversación de WhatsApp de la mascota", call: (c, X) => c.get("/clinical/conversations/find_conversation", { petId: X.petId }) },
  { name: "conversación de WhatsApp del propietario", call: (c, X) => c.get("/clinical/conversations/find_conversation", { ownId: X.ownId }) },
  { name: "archivo de un mensaje de WhatsApp", call: (c, X) => c.get("/clinical/conversations/message_file", { cmsId: X.fileCmsId }), ownStatus: 200 },
  { name: "usuario veterinario", call: (c, X) => c.get("/security/users/get_user", { useId: X.vetUseId }) },
  { name: "usuario administrador", call: (c, X) => c.get("/security/users/get_user", { useId: X.adminUseId }) },
  { name: "firma del usuario", call: (c, X) => c.get("/security/users/get_user_signature", { useId: X.vetUseId }) },
  { name: "perfil propio", call: (c, X) => c.get("/security/profiles/get_profile", { proId: X.proId }) },
  { name: "perfil Administrador", call: (c, X) => c.get("/security/profiles/get_profile", { proId: X.adminProId }) },
  { name: "permisos del perfil", call: (c, X) => c.get("/security/permissions/get_profile_permissions", { proId: X.proId }) },
  { name: "permisos del perfil Administrador", call: (c, X) => c.get("/security/permissions/get_profile_permissions", { proId: X.adminProId }) },
  { name: "permisos del usuario", call: (c, X) => c.get("/security/permissions/get_user_permissions", { useId: X.vetUseId }) },
];

describe("Detalle: un id de B responde 404 a A", () => {
  test.each(DETAILS.map((detail) => [detail.name, detail]))("%s", async (_name, detail) => {
    const own = await detail.call(clients.B, clinics.B);
    expect({ status: own.status }).toEqual({ status: detail.ownStatus ?? 200 });

    const res = await detail.call(clients.A, clinics.B);
    expect({ what: describeResponse(`${detail.name} de B como A`, res), status: res.status }).toEqual(expect.objectContaining({ status: 404 }));
    expect(leakedIds(res.body, allIdsOf(clinics.B))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Escrituras de A con ids de B. Cuerpos válidos (un 400 de validación no prueba nada): las referencias
// que no son el objetivo apuntan a datos de A. `call(client, own, target)`: own = A, target = B.
// ---------------------------------------------------------------------------------------------
const MUTATIONS = [
  // Propietarios
  {
    name: "editar el propietario",
    call: (c, own, t) =>
      c.post("/clinical/owners/save_owner", { ownId: t.ownId, documentType: "CC", documentNumber: "55667788", name: "Cambiado por A", mobile: "3009998877" }),
  },
  { name: "registrar consentimiento", call: (c, own, t) => c.post("/clinical/owners/save_consent", { ownId: t.ownId, method: "DIGITAL_FORM" }) },
  { name: "revocar consentimiento", call: (c, own, t) => c.put("/clinical/owners/revoke_consent", { ownId: t.ownId, reason: "Revocado desde otra clínica" }) },
  { name: "desactivar el propietario", call: (c, own, t) => c.put("/clinical/owners/change_status_owner", { ownId: t.ownId, staId: 2 }) },
  { name: "eliminar el propietario", call: (c, own, t) => c.put("/clinical/owners/delete_owner", { ownId: t.ownId }) },
  // Mascotas
  {
    name: "editar la mascota",
    call: (c, own, t) => c.post("/clinical/pets/save_pet", { petId: t.petId, ownId: own.ownId, name: "Cambiado por A", speciesOther: "Felino" }),
  },
  { name: "registrar el fallecimiento", call: (c, own, t) => c.put("/clinical/pets/set_deceased_pet", { petId: t.petId, deceasedAt: dateOnlyDaysAgo(1) }) },
  { name: "desactivar la mascota", call: (c, own, t) => c.put("/clinical/pets/change_status_pet", { petId: t.petId, staId: 2 }) },
  { name: "eliminar la mascota", call: (c, own, t) => c.put("/clinical/pets/delete_pet", { petId: t.petId }) },
  // Historia clínica
  ...["consultationId", "closedConsultationId", "vaccinationId", "prescriptionId", "dewormingId"].map((key) => ({
    name: `anular el registro clínico (${key})`,
    call: (c, own, t) => c.put("/clinical/clinicalRecords/void_clinical_record", { clrId: t[key], reason: "Anulación desde otra clínica" }),
  })),
  // Consulta
  { name: "editar la consulta abierta", call: (c, own, t) => c.post("/clinical/consultations/save_consultation", { clrId: t.consultationId, reason: "Cambiado por A" }) },
  { name: "cerrar la consulta", call: (c, own, t) => c.put("/clinical/consultations/close_consultation", { clrId: t.consultationId }) },
  {
    name: "cerrar la consulta agendando el control",
    call: (c, own, t) => c.put("/clinical/consultations/close_consultation", { clrId: t.consultationId, control: { start: tomorrowAtUtc(17) } }),
  },
  {
    name: "corregir la consulta cerrada",
    call: (c, own, t) =>
      c.put("/clinical/consultations/correct_consultation", {
        clrId: t.closedConsultationId,
        correctionReason: "Corrección desde otra clínica",
        reason: "Cambiado por A",
        weightKg: 13,
        presumptiveDiagnosis: "Cambiado por A",
      }),
  },
  // Vacunación
  { name: "editar la vacunación", call: (c, own, t) => c.post("/clinical/vaccinations/save_vaccination", { clrId: t.vaccinationId, vaccineOther: "Otra", lot: "X-1" }) },
  { name: "cerrar la vacunación", call: (c, own, t) => c.put("/clinical/vaccinations/close_vaccination", { clrId: t.vaccinationId }) },
  {
    name: "corregir la vacunación",
    call: (c, own, t) =>
      c.put("/clinical/vaccinations/correct_vaccination", { clrId: t.vaccinationId, correctionReason: "Corrección desde otra clínica", vaccineOther: "Otra", lot: "X-2" }),
  },
  // Adjuntos (ADR-0020)
  ...["attId", "petAttId", "photoAttId"].map((key) => ({
    name: `anular el adjunto (${key})`,
    call: (c, own, t) => c.put("/clinical/attachments/void_attachment", { attId: t[key], reason: "Anulado desde otra clínica" }),
  })),
  { name: "cambiar la foto de la mascota", call: (c, own, t) => c.upload("PUT", "/clinical/pets/save_pet_photo", { petId: t.petId }, TINY_PNG_FILE, { idempotencyKey: true }) },
  // Desparasitación (ADR-0021)
  {
    name: "editar la desparasitación",
    call: (c, own, t) => c.post("/clinical/dewormings/save_deworming", { clrId: t.dewormingId, type: "EXTERNAL", productOther: "Otro producto" }),
  },
  { name: "cerrar la desparasitación", call: (c, own, t) => c.put("/clinical/dewormings/close_deworming", { clrId: t.dewormingId }) },
  {
    name: "corregir la desparasitación",
    call: (c, own, t) =>
      c.put("/clinical/dewormings/correct_deworming", { clrId: t.dewormingId, correctionReason: "Corrección desde otra clínica", type: "EXTERNAL", productOther: "Otro producto" }),
  },
  // Fórmula
  {
    name: "editar la fórmula",
    call: (c, own, t) => c.post("/clinical/prescriptions/save_prescription", { clrId: t.prescriptionId, diagnosis: "Cambiado por A", items: ITEMS }),
  },
  { name: "cerrar la fórmula", call: (c, own, t) => c.put("/clinical/prescriptions/close_prescription", { clrId: t.prescriptionId }) },
  {
    name: "corregir la fórmula",
    call: (c, own, t) =>
      c.put("/clinical/prescriptions/correct_prescription", {
        clrId: t.prescriptionId,
        correctionReason: "Corrección desde otra clínica",
        diagnosis: "Cambiado por A",
        items: ITEMS,
      }),
  },
  // Horario (ADR-0019)
  { name: "quitar el cierre", call: (c, own, t) => c.put("/clinical/schedules/delete_closure", { cclId: t.cclId }) },
  { name: "quitar la ausencia", call: (c, own, t) => c.put("/clinical/schedules/delete_absence", { vabId: t.vabId }) },
  // Bandeja de WhatsApp (ADR-0023)
  { name: "contestar la conversación", call: (c, own, t) => c.post("/clinical/conversations/send_message", { cnvId: t.cnvId, text: "Desde otra clínica" }, { idempotencyKey: true }) },
  { name: "enviar la plantilla", call: (c, own, t) => c.post("/clinical/conversations/send_resume_template", { cnvId: t.cnvId }, { idempotencyKey: true }) },
  { name: "reintentar un mensaje", call: (c, own, t) => c.put("/clinical/conversations/retry_message", { cmsId: t.replyCmsId }) },
  { name: "reintentar un mensaje recibido", call: (c, own, t) => c.put("/clinical/conversations/retry_message", { cmsId: t.inCmsId }) },
  { name: "ligar la conversación", call: (c, own, t) => c.put("/clinical/conversations/link_conversation", { cnvId: t.fileCnvId, ownId: own.ownId }) },
  { name: "quitar el propietario de la conversación", call: (c, own, t) => c.put("/clinical/conversations/link_conversation", { cnvId: t.cnvId, ownId: null }) },
  { name: "asignar la conversación", call: (c, own, t) => c.put("/clinical/conversations/assign_conversation", { cnvId: t.cnvId, useId: own.adminUseId }) },
  { name: "cerrar la conversación", call: (c, own, t) => c.put("/clinical/conversations/close_conversation", { cnvId: t.cnvId }) },
  { name: "reabrir la conversación", call: (c, own, t) => c.put("/clinical/conversations/reopen_conversation", { cnvId: t.fileCnvId }) },
  // Recordatorios (ADR-0018)
  { name: "reenviar un recordatorio", call: (c, own, t) => c.put("/clinical/reminders/resend_reminder", { remId: t.remId }) },
  { name: "no enviar un recordatorio", call: (c, own, t) => c.put("/clinical/reminders/skip_reminder", { remId: t.remId }) },
  { name: "cambiar el horario del veterinario", call: (c, own, t) => c.put("/clinical/schedules/save_vet_hours", { vetId: t.vetUseId, hours: [{ weekday: 1, open: "08:00", close: "09:00" }] }) },
  {
    name: "registrar una ausencia del veterinario",
    call: (c, own, t) => {
      const start = new Date(Date.now() + 200 * 86_400_000);
      return c.post(
        "/clinical/schedules/create_absence",
        { vetId: t.vetUseId, start: start.toISOString(), end: new Date(start.getTime() + 86_400_000).toISOString(), reason: "Desde otra clínica" },
        { idempotencyKey: true }
      );
    },
  },
  // Agenda
  {
    name: "reprogramar la cita",
    call: (c, own, t) => {
      const start = tomorrowAtUtc(19);
      return c.post("/clinical/appointments/save_appointment", { aptId: t.aptId, vetId: own.vetUseId, type: "CONTROL", start, end: plusMinutes(start, 30) });
    },
  },
  { name: "confirmar la cita", call: (c, own, t) => c.put("/clinical/appointments/confirm_appointment", { aptId: t.aptId }) },
  { name: "marcar inasistencia", call: (c, own, t) => c.put("/clinical/appointments/mark_no_show_appointment", { aptId: t.aptId }) },
  { name: "cancelar la cita", call: (c, own, t) => c.put("/clinical/appointments/cancel_appointment", { aptId: t.aptId, reason: "Cancelada desde otra clínica" }) },
  // Sala de espera (ADR-0022).
  { name: "marcar la llegada", call: (c, own, t) => c.put("/clinical/appointments/check_in_appointment", { aptId: t.aptId }) },
  { name: "deshacer la llegada", call: (c, own, t) => c.put("/clinical/appointments/undo_check_in_appointment", { aptId: t.walkInAptId }) },
  { name: "quitar la marca de urgente", call: (c, own, t) => c.put("/clinical/appointments/set_urgent_appointment", { aptId: t.walkInAptId, urgent: false }) },
  { name: "cancelar la llegada sin cita (se fue)", call: (c, own, t) => c.put("/clinical/appointments/cancel_appointment", { aptId: t.walkInAptId, reason: "Se fue sin ser atendido" }) },
  { name: "atender la llegada sin cita", call: (c, own, t) => c.put("/clinical/appointments/attend_appointment", { aptId: t.walkInAptId }) },
  { name: "atender la cita (consulta)", call: (c, own, t) => c.put("/clinical/appointments/attend_appointment", { aptId: t.aptId }) },
  {
    name: "atender la cita (vacunación)",
    call: (c, own, t) => c.put("/clinical/appointments/attend_appointment", { aptId: t.aptId, vaccination: { vaccineOther: "Rabia" } }),
  },
  {
    name: "atender la cita (desparasitación)",
    call: (c, own, t) => c.put("/clinical/appointments/attend_appointment", { aptId: t.aptId, deworming: { type: "INTERNAL", productOther: "Drontal" } }),
  },
  // Catálogo de vacunas de la clínica
  { name: "editar la vacuna", call: (c, own, t) => c.post("/admin/vaccines/save_vaccine", { vcnId: t.vcnId, name: "Cambiada por A", boosterDays: 30 }) },
  { name: "desactivar la vacuna", call: (c, own, t) => c.put("/admin/vaccines/change_status_vaccine", { vcnId: t.vcnId, staId: 2 }) },
  { name: "eliminar la vacuna", call: (c, own, t) => c.put("/admin/vaccines/delete_vaccine", { vcnId: t.vcnId }) },
  // Inventario
  { name: "editar el servicio", call: (c, own, t) => c.post("/admin/services/save_service", { svcId: t.svcId, name: "Cambiado por A", price: "1", vat: "EXCLUDED" }) },
  { name: "inactivar el servicio", call: (c, own, t) => c.put("/admin/services/change_status_service", { svcId: t.svcId, staId: 2 }) },
  {
    name: "editar el borrador de venta",
    call: (c, own, t) => c.post("/billing/sales/save_sale", { salId: t.draftSalId, buyerType: "FINAL_CONSUMER", lines: [{ kind: "SERVICE", svcId: own.svcId, quantity: "1" }] }),
  },
  { name: "descartar el borrador de venta", call: (c, own, t) => c.put("/billing/sales/discard_sale", { salId: t.draftSalId, reason: "Desde otra clínica" }) },
  {
    name: "cobrar el borrador de venta",
    call: (c, own, t) => c.put("/billing/sales/confirm_sale", { salId: t.draftSalId, payments: [{ method: "CASH", amount: "50000" }] }, { idempotencyKey: true }),
  },
  {
    name: "nota crédito de la venta",
    call: (c, own, t) =>
      c.post(
        "/billing/creditNotes/create_credit_note",
        { salId: t.salId, concept: "DISCOUNT", reason: "Desde otra clínica", refundMethod: "TRANSFER", lines: [{ slnId: t.slnId, amount: "100" }] },
        { idempotencyKey: true }
      ),
  },
  {
    name: "movimiento en el turno de caja",
    call: (c, own, t) => c.post("/billing/cashSessions/create_cash_movement", { cshId: t.cshId, type: "IN", amount: "1000", reason: "Desde otra clínica" }, { idempotencyKey: true }),
  },
  { name: "cerrar el turno de caja", call: (c, own, t) => c.put("/billing/cashSessions/close_cash_session", { cshId: t.cshId, countedAmount: "0", reason: "Desde otra clínica" }, { idempotencyKey: true }) },
  { name: "editar el producto", call: (c, own, t) => c.post("/inventory/products/save_product", { prdId: t.prdId, name: "Cambiado por A", type: "MEDICATION", unit: "TABLET" }) },
  { name: "inactivar el producto", call: (c, own, t) => c.put("/inventory/products/change_product_status", { prdId: t.prdId, staId: 2 }) },
  { name: "anular la entrada de compra", call: (c, own, t) => c.put("/inventory/stockMovements/void_entry", { senId: t.senId, reason: "Anulada desde otra clínica" }) },
  // Usuarios
  {
    name: "editar el usuario",
    call: (c, own, t) =>
      c.post("/security/users/save_user", {
        useId: t.vetUseId,
        name: "Cambiado",
        lastname: "Por A",
        email: "cambiado.por.a@aislamiento.test",
        proId: own.vetProId,
        professionalCard: "TP-CAMBIADA",
      }),
  },
  {
    name: "cambiar la contraseña del administrador",
    call: (c, own, t) =>
      c.post("/security/users/save_user", {
        useId: t.adminUseId,
        name: "Admin",
        lastname: "Clínica B",
        email: t.adminEmail,
        proId: own.adminProId,
        password: "Robada12345",
      }),
  },
  { name: "desactivar el usuario", call: (c, own, t) => c.put("/security/users/change_status_user", { useId: t.vetUseId, staId: 2 }) },
  { name: "desactivar al administrador", call: (c, own, t) => c.put("/security/users/change_status_user", { useId: t.adminUseId, staId: 2 }) },
  { name: "cargar la firma del usuario", call: (c, own, t) => c.put("/security/users/save_user_signature", { useId: t.vetUseId, image: TINY_PNG }) },
  { name: "eliminar el usuario", call: (c, own, t) => c.put("/security/users/delete_user", { useId: t.vetUseId }) },
  // Perfiles y permisos
  { name: "editar el perfil", call: (c, own, t) => c.post("/security/profiles/save_profile", { proId: t.proId, name: "Cambiado por A" }) },
  { name: "editar el perfil Administrador", call: (c, own, t) => c.post("/security/profiles/save_profile", { proId: t.adminProId, name: "Cambiado por A" }) },
  { name: "desactivar el perfil", call: (c, own, t) => c.put("/security/profiles/change_status_profile", { proId: t.proId, staId: 2 }) },
  { name: "eliminar el perfil", call: (c, own, t) => c.put("/security/profiles/delete_profile", { proId: t.proId }) },
  { name: "guardar permisos del perfil", call: (c, own, t) => c.put("/security/permissions/save_profile_permissions", { proId: t.proId, perIds: [1] }) },
  {
    name: "quitar permisos al perfil Administrador",
    call: (c, own, t) => c.put("/security/permissions/save_profile_permissions", { proId: t.adminProId, perIds: [1] }),
  },
  { name: "guardar permisos del usuario", call: (c, own, t) => c.put("/security/permissions/save_user_permissions", { useId: t.vetUseId, perIds: [1] }) },
];

// Crear en A con una referencia a B: el servidor la rechaza (400 o 404) y no crea nada.
const CROSS_REFERENCES = [
  // Bandeja de WhatsApp (ADR-0023): una conversación de A no se liga ni se asigna a nada de B.
  { name: "conversación ligada al propietario de B", call: (c, own, t) => c.put("/clinical/conversations/link_conversation", { cnvId: own.fileCnvId, ownId: t.ownId }) },
  { name: "conversación ligada a la mascota de B", call: (c, own, t) => c.put("/clinical/conversations/link_conversation", { cnvId: own.fileCnvId, ownId: own.ownId, petId: t.petId }) },
  { name: "conversación asignada al veterinario de B", call: (c, own, t) => c.put("/clinical/conversations/assign_conversation", { cnvId: own.fileCnvId, useId: t.vetUseId }) },
  {
    name: "adjunto para una mascota de B",
    call: (c, own, t) => c.upload("POST", "/clinical/attachments/upload_attachment", { petId: t.petId, category: "PHOTO" }, TINY_JPEG, { idempotencyKey: true }),
  },
  {
    name: "adjunto de una mascota propia en un registro de B",
    call: (c, own, t) =>
      c.upload("POST", "/clinical/attachments/upload_attachment", { petId: own.petId, clrId: t.closedConsultationId, category: "LAB" }, TINY_JPEG, { idempotencyKey: true }),
  },
  {
    name: "adjunto de una mascota de B en un registro de B",
    call: (c, own, t) =>
      c.upload("POST", "/clinical/attachments/upload_attachment", { petId: t.petId, clrId: t.closedConsultationId, category: "LAB" }, TINY_JPEG, { idempotencyKey: true }),
  },
  {
    name: "mascota con propietario de B",
    call: (c, own, t) => c.post("/clinical/pets/save_pet", { ownId: t.ownId, name: "Intrusa", speciesOther: "Canino" }, { idempotencyKey: true }),
  },
  {
    name: "consulta para una mascota de B",
    call: (c, own, t) => c.post("/clinical/consultations/save_consultation", { petId: t.petId, reason: "Intrusa" }, { idempotencyKey: true }),
  },
  {
    name: "vacunación con una vacuna de B",
    call: (c, own, t) => c.post("/clinical/vaccinations/save_vaccination", { petId: own.petId, vaccineId: t.vcnId }, { idempotencyKey: true }),
  },
  {
    name: "vacunación con un veterinario de B",
    call: (c, own, t) => c.post("/clinical/vaccinations/save_vaccination", { petId: own.petId, vaccineOther: "Rabia", vetId: t.vetUseId }, { idempotencyKey: true }),
  },
  {
    name: "fórmula con una consulta de origen de B",
    call: (c, own, t) =>
      c.post("/clinical/prescriptions/save_prescription", { petId: own.petId, consultationId: t.consultationId, items: ITEMS }, { idempotencyKey: true }),
  },
  {
    name: "cita para una mascota de B",
    call: (c, own, t) => {
      const start = tomorrowAtUtc(20);
      return c.post(
        "/clinical/appointments/save_appointment",
        { petId: t.petId, vetId: own.vetUseId, type: "CONSULTATION", start, end: plusMinutes(start, 30) },
        { idempotencyKey: true }
      );
    },
  },
  {
    name: "cita con un veterinario de B",
    call: (c, own, t) => {
      const start = tomorrowAtUtc(20);
      return c.post(
        "/clinical/appointments/save_appointment",
        { petId: own.petId, vetId: t.vetUseId, type: "CONSULTATION", start, end: plusMinutes(start, 30) },
        { idempotencyKey: true }
      );
    },
  },
  {
    name: "llegada sin cita para una mascota de B",
    call: (c, own, t) =>
      c.post("/clinical/appointments/walk_in_appointment", { petId: t.petId, vetId: own.vetUseId, type: "CONSULTATION", reason: "Intrusa" }, { idempotencyKey: true }),
  },
  {
    name: "llegada sin cita con un veterinario de B",
    call: (c, own, t) =>
      c.post("/clinical/appointments/walk_in_appointment", { petId: own.petId, vetId: t.vetUseId, type: "CONSULTATION", reason: "Intrusa" }, { idempotencyKey: true }),
  },
  {
    name: "salida de un producto de B",
    call: (c, own, t) => c.post("/inventory/stockMovements/create_exit", { prdId: t.prdId, pltId: t.pltId, type: "INTERNAL_USE", quantity: "1" }, { idempotencyKey: true }),
  },
  {
    name: "salida de un producto propio con un lote de B",
    call: (c, own, t) => c.post("/inventory/stockMovements/create_exit", { prdId: own.prdId, pltId: t.pltId, type: "INTERNAL_USE", quantity: "1" }, { idempotencyKey: true }),
  },
  {
    name: "uso en paciente ligado a un registro clínico de B",
    call: (c, own, t) =>
      c.post("/inventory/stockMovements/create_exit", { prdId: own.prdId, pltId: own.pltId, type: "PATIENT_USE", quantity: "1", clrId: t.vaccinationId }, { idempotencyKey: true }),
  },
  {
    name: "ajuste de un producto de B",
    call: (c, own, t) =>
      c.post("/inventory/stockMovements/create_adjustment", { prdId: t.prdId, pltId: t.pltId, type: "ADJUST_IN", quantity: "5", reason: "Desde otra clínica" }, { idempotencyKey: true }),
  },
  {
    name: "entrada de compra con un producto de B",
    call: (c, own, t) =>
      c.post(
        "/inventory/stockMovements/create_entry",
        { date: dateOnlyDaysAgo(1), supplier: "Intruso", lines: [{ prdId: t.prdId, lotNumber: "X", expiryDate: "2099-01-01", quantity: "1" }] },
        { idempotencyKey: true }
      ),
  },
  {
    name: "producto vacuna ligado a una vacuna de B",
    call: (c, own, t) => c.post("/inventory/products/save_product", { name: "Intruso", type: "VACCINE", unit: "DOSE", vaccineId: t.vcnId }, { idempotencyKey: true }),
  },
  {
    name: "vacunación con un lote del inventario de B",
    call: (c, own, t) => c.post("/clinical/vaccinations/save_vaccination", { petId: own.petId, vaccineId: own.vcnId, lotId: t.vaccineLotId }, { idempotencyKey: true }),
  },
  {
    name: "desparasitación para una mascota de B",
    call: (c, own, t) => c.post("/clinical/dewormings/save_deworming", { petId: t.petId, type: "INTERNAL", productOther: "Drontal" }, { idempotencyKey: true }),
  },
  {
    name: "desparasitación con un lote del inventario de B",
    call: (c, own, t) => c.post("/clinical/dewormings/save_deworming", { petId: own.petId, type: "INTERNAL", lotId: t.pltId, quantity: "1" }, { idempotencyKey: true }),
  },
  {
    name: "desparasitación con un veterinario de B",
    call: (c, own, t) => c.post("/clinical/dewormings/save_deworming", { petId: own.petId, type: "INTERNAL", productOther: "Drontal", vetId: t.vetUseId }, { idempotencyKey: true }),
  },
  {
    name: "venta a un propietario de B",
    call: (c, own, t) => c.post("/billing/sales/save_sale", { buyerType: "OWNER", ownId: t.ownId, lines: [{ kind: "SERVICE", svcId: own.svcId, quantity: "1" }] }, { idempotencyKey: true }),
  },
  {
    name: "venta con un servicio de B",
    call: (c, own, t) => c.post("/billing/sales/save_sale", { buyerType: "FINAL_CONSUMER", lines: [{ kind: "SERVICE", svcId: t.svcId, quantity: "1" }] }, { idempotencyKey: true }),
  },
  {
    name: "venta con un producto de B",
    call: (c, own, t) => c.post("/billing/sales/save_sale", { buyerType: "FINAL_CONSUMER", lines: [{ kind: "PRODUCT", prdId: t.prdId, quantity: "1", unitPrice: "1000" }] }, { idempotencyKey: true }),
  },
  {
    name: "venta con un lote de B",
    call: (c, own, t) =>
      c.post("/billing/sales/save_sale", { buyerType: "FINAL_CONSUMER", lines: [{ kind: "PRODUCT", prdId: own.prdId, pltId: t.pltId, quantity: "1", unitPrice: "1000" }] }, { idempotencyKey: true }),
  },
  {
    name: "venta que cobra una atención de B",
    call: (c, own, t) =>
      c.post(
        "/billing/sales/save_sale",
        { buyerType: "OWNER", ownId: own.ownId, lines: [{ kind: "SERVICE", svcId: own.svcId, quantity: "1", clrId: t.closedConsultationId }] },
        { idempotencyKey: true }
      ),
  },
  {
    name: "nota crédito de una venta propia con una línea de B",
    call: (c, own, t) =>
      c.post(
        "/billing/creditNotes/create_credit_note",
        { salId: own.salId, concept: "DISCOUNT", reason: "Desde otra clínica", refundMethod: "TRANSFER", lines: [{ slnId: t.slnId, amount: "100" }] },
        { idempotencyKey: true }
      ),
  },
  {
    name: "usuario con un perfil de B",
    call: (c, own, t) =>
      c.post(
        "/security/users/save_user",
        { name: "Intruso", lastname: "De A", email: "intruso@aislamiento.test", proId: t.vetProId, password: "Intruso12345" },
        { idempotencyKey: true }
      ),
  },
];

/** Lecturas de B que deben quedar idénticas después de todos los intentos de A. */
const SNAPSHOTS = [
  ...DETAILS.filter((detail) => !detail.ownStatus),
  ...LISTS.filter((list) => list.own.length > 0),
  { name: "carnet de vacunas", call: (c, X) => c.get("/clinical/vaccinations/get_pet_vaccinations", { petId: X.petId }) },
  { name: "desparasitaciones", call: (c, X) => c.get("/clinical/dewormings/get_pet_dewormings", { petId: X.petId }) },
];

const readAll = (client, clinic) =>
  Promise.all(
    SNAPSHOTS.map(async (snapshot) => {
      const res = await snapshot.call(client, clinic);
      return { name: snapshot.name, status: res.status, body: res.body };
    })
  );

describe("Escrituras: A no cambia nada de B", () => {
  let before;

  beforeAll(async () => {
    before = await readAll(clients.B, clinics.B);
  });

  test.each(MUTATIONS.map((mutation) => [mutation.name, mutation]))("%s con el id de B responde 404", async (_name, mutation) => {
    const res = await mutation.call(clients.A, clinics.A, clinics.B);
    expect({ what: describeResponse(`${mutation.name} (B) como A`, res), status: res.status }).toEqual(expect.objectContaining({ status: 404 }));
    expect(leakedIds(res.body, allIdsOf(clinics.B))).toEqual([]);
  });

  test.each(CROSS_REFERENCES.map((reference) => [reference.name, reference]))("crear en A una %s se rechaza", async (_name, reference) => {
    const res = await reference.call(clients.A, clinics.A, clinics.B);
    expect({ what: describeResponse(`${reference.name} como A`, res), rejected: [400, 404].includes(res.status) }).toEqual(
      expect.objectContaining({ rejected: true })
    );
    expect(leakedIds(res.body, allIdsOf(clinics.B))).toEqual([]);
  });

  test("reusar en A la clave de idempotencia con la que B creó su propietario no devuelve el propietario de B", async () => {
    // Control positivo: B repite su alta con la misma clave y el mismo contenido, y recibe su propio propietario.
    const replay = await clients.B.post(
      "/clinical/owners/save_owner",
      { documentType: "CC", documentNumber: "10203040", name: "Propietario B", mobile: "3001234567", consent: { method: "PAPER_SIGNED" } },
      { idempotencyKey: clinics.B.keys.owner }
    );
    expect(expectStatus(replay, [200, 201], "repetición del alta de B").ownId).toBe(clinics.B.ownId);

    const res = await clients.A.post(
      "/clinical/owners/save_owner",
      { documentType: "CC", documentNumber: "11223344", name: "Propietario con clave ajena", mobile: "3001234567", consent: { method: "PAPER_SIGNED" } },
      { idempotencyKey: clinics.B.keys.owner }
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(leakedIds(res.body, allIdsOf(clinics.B))).toEqual([]);
  });

  test("cargar en A un Excel con el nombre del producto de B crea uno propio de A y no toca el de B", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Productos");
    sheet.addRow(["Código", "Nombre", "Presentación", "Tipo", "Unidad", "Stock mínimo", "Precio de venta con IVA", "IVA", "Vacuna del catálogo", "Lote", "Vencimiento", "Cantidad", "Costo unitario"]);
    sheet.addRow([null, "Amoxicilina B", null, "Medicamento", "Tableta", null, null, null, null, "IMP-1", dateOnlyDaysAhead(300), 7, null]);
    const file = Buffer.from(await workbook.xlsx.writeBuffer()).toString("base64");
    const preview = expectStatus(await clients.A.post("/inventory/stockMovements/preview_import", { file }), 200, "vista previa de A");
    expect(preview.summary).toEqual(expect.objectContaining({ newProducts: 1, existingProducts: 0 }));
    const res = await clients.A.post("/inventory/stockMovements/confirm_import", { file, fileName: "a.xlsx" }, { idempotencyKey: true });
    expectStatus(res, 201, "carga de A");
    expect(leakedIds(res.body, allIdsOf(clinics.B))).toEqual([]);
  });

  test("después de todos los intentos de A, lo que lee B es idéntico a lo de antes", async () => {
    const after = await readAll(clients.B, clinics.B);
    expect(after).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------
// Un cliId en el body se ignora: la clínica sale de la sesión (ADR-0015, decisión 2; DEC-005).
// ---------------------------------------------------------------------------------------------
const BODY_CLINIC_CASES = [
  {
    name: "propietario",
    create: (c, cliId) =>
      c.post(
        "/clinical/owners/save_owner",
        { cliId, documentType: "CC", documentNumber: "99887766", name: "Propietario con cliId ajeno", mobile: "3001112233", consent: { method: "PAPER_SIGNED" } },
        { idempotencyKey: true }
      ),
    id: "ownId",
    read: (c, id) => c.get("/clinical/owners/get_owner", { ownId: id }),
    list: (c) => c.post("/clinical/owners/pagination_owners", {}),
  },
  {
    name: "mascota",
    create: (c, cliId, own) =>
      c.post("/clinical/pets/save_pet", { cliId, ownId: own.ownId, name: "Mascota con cliId ajeno", speciesOther: "Felino" }, { idempotencyKey: true }),
    id: "petId",
    read: (c, id) => c.get("/clinical/pets/get_pet", { petId: id }),
    list: (c) => c.post("/clinical/pets/pagination_pets", {}),
  },
  {
    name: "vacuna",
    create: (c, cliId) => c.post("/admin/vaccines/save_vaccine", { cliId, name: "Vacuna con cliId ajeno" }, { idempotencyKey: true }),
    id: "vcnId",
    read: (c, id) => c.get("/admin/vaccines/get_vaccine", { vcnId: id }),
    list: (c) => c.post("/admin/vaccines/pagination_vaccines", {}),
  },
  {
    name: "producto del inventario",
    create: (c, cliId) => c.post("/inventory/products/save_product", { cliId, name: "Producto con cliId ajeno", type: "RETAIL", unit: "UNIT" }, { idempotencyKey: true }),
    id: "prdId",
    read: (c, id) => c.get("/inventory/products/get_product", { prdId: id }),
    list: (c) => c.post("/inventory/products/pagination_products", {}),
  },
  {
    name: "servicio",
    create: (c, cliId) => c.post("/admin/services/save_service", { cliId, name: "Servicio con cliId ajeno", price: "1000", vat: "EXCLUDED" }, { idempotencyKey: true }),
    id: "svcId",
    read: (c, id) => c.get("/admin/services/get_service", { svcId: id }),
    list: (c) => c.post("/admin/services/pagination_services", {}),
  },
  {
    name: "perfil",
    create: (c, cliId) => c.post("/security/profiles/save_profile", { cliId, name: "Perfil con cliId ajeno" }, { idempotencyKey: true }),
    id: "proId",
    read: (c, id) => c.get("/security/profiles/get_profile", { proId: id }),
    list: (c) => c.post("/security/profiles/pagination_profiles", {}),
  },
];

describe("Un cliId en el body se ignora", () => {
  test.each(BODY_CLINIC_CASES.map((item) => [item.name, item]))("%s creado por A con el cliId de B queda en A", async (_name, item) => {
    const created = expectStatus(await item.create(clients.A, clinics.B.cliId, clinics.A), [200, 201], `crear ${item.name} con cliId de B`);
    const id = created[item.id];
    expect(typeof id).toBe("string");

    expect((await item.read(clients.A, id)).status).toBe(200);
    expect((await item.read(clients.B, id)).status).toBe(404);
    const listB = await item.list(clients.B);
    expect(listB.status).toBe(200);
    expect(leakedIds(listB.body, [id])).toEqual([]);
  });

  test("A guarda los datos de su clínica con el cliId de B: cambia A y B queda igual", async () => {
    const beforeB = await clients.B.get("/admin/clinicSettings/get_clinic_settings");
    const res = await clients.A.put("/admin/clinicSettings/save_clinic_settings", { ...clinicBody("A editada", "900111222"), cliId: clinics.B.cliId });
    expectStatus(res, 200, "guardar los datos de la clínica");

    const settingsA = expectStatus(await clients.A.get("/admin/clinicSettings/get_clinic_settings"), 200, "datos de A");
    expect(settingsA).toEqual(expect.objectContaining({ cliId: clinics.A.cliId, name: "Clínica A editada" }));
    expect(await clients.B.get("/admin/clinicSettings/get_clinic_settings")).toEqual(beforeB);
  });
});

describe("Área de la plataforma", () => {
  const PLATFORM_ROUTES = [
    { name: "listar clínicas", call: (c) => c.post("/platform/clinics/pagination_clinics", {}) },
    { name: "ver una clínica", call: (c) => c.get("/platform/clinics/get_clinic", { cliId: clinics.B.cliId }) },
    { name: "editar una clínica", call: (c) => c.put("/platform/clinics/update_clinic", { cliId: clinics.B.cliId, ...clinicBody("B", "900333444") }) },
    { name: "suspender una clínica", call: (c) => c.put("/platform/clinics/change_status_clinic", { cliId: clinics.B.cliId, staId: 2 }) },
    {
      name: "crear una clínica",
      call: (c) =>
        c.post(
          "/platform/clinics/create_clinic",
          { ...clinicBody("Intrusa", "900555666"), adminName: "X", adminLastname: "Y", adminEmail: "intrusa@aislamiento.test" },
          { idempotencyKey: true }
        ),
    },
  ];

  test.each(PLATFORM_ROUTES.map((route) => [route.name, route]))("el administrador de A no ve el área: %s responde 404", async (_name, route) => {
    const res = await route.call(clients.A);
    expect({ what: describeResponse(route.name, res), status: res.status }).toEqual(expect.objectContaining({ status: 404 }));
  });

  test.each([
    [901, "crear clínicas (plataforma)"],
    [111, "crear especies (solo la plataforma gestiona el catálogo)"],
  ])("A no puede darle a un perfil suyo el permiso %i, %s: 400", async (perId) => {
    const res = await clients.A.put("/security/permissions/save_profile_permissions", { proId: clinics.A.proId, perIds: [1, perId] });
    expect({ what: describeResponse(`permiso ${perId}`, res), status: res.status }).toEqual(expect.objectContaining({ status: 400 }));
  });

  test("la plataforma no lee datos clínicos de una clínica", async () => {
    const owner = await platform.get("/clinical/owners/get_owner", { ownId: clinics.B.ownId });
    expect([403, 404]).toContain(owner.status);
    const owners = await platform.post("/clinical/owners/pagination_owners", {});
    expect([403, 404]).toContain(owners.status);
    const clinicList = expectStatus(await platform.post("/platform/clinics/pagination_clinics", {}), 200, "clínicas de la plataforma");
    expect(leakedIds(clinicList.results, [clinics.B.cliId, clinics.A.cliId])).toEqual([clinics.B.cliId, clinics.A.cliId]);
    const clinical = [clinics.B.ownId, clinics.B.petId, clinics.B.consultationId, clinics.B.aptId, clinics.A.ownId, clinics.A.petId];
    expect(leakedIds(clinicList, clinical)).toEqual([]);
    // Espacio de los adjuntos de cada clínica (ADR-0020, decisión 11): lo ve, sin ver los adjuntos.
    const storage = Object.fromEntries(clinicList.results.map((item) => [item.cliId, item.storageBytes]));
    expect(storage[clinics.A.cliId]).toBeGreaterThan(0);
    expect(storage[clinics.B.cliId]).toBeGreaterThan(0);
    expect(leakedIds(clinicList, [clinics.A.attId, clinics.B.attId, clinics.A.photoAttId, clinics.B.photoAttId])).toEqual([]);
  });
});

describe("Bandeja de WhatsApp: el webhook escribe solo en la clínica del número (ADR-0023)", () => {
  const search = (client, digits) => client.post("/clinical/conversations/pagination_conversations", { search: digits });

  test("el mensaje del celular del propietario quedó ligado a su propietario y su mascota en cada clínica", () => {
    expect([clinics.A.cnvOwnerLinked, clinics.B.cnvOwnerLinked]).toEqual([true, true]);
  });

  test("un mensaje que entra por el número de A aparece en A y no en B", async () => {
    const res = await postWhatsappWebhook(server.baseUrl, whatsappInbound(`SIM-${clinics.A.cliId}`, { from: "573159990001", id: `wamid.SOLO-A-${Date.now()}`, type: "text", text: { body: "Solo para A" } }));
    expect(res.status).toBe(200);
    const inA = expectStatus(await search(clients.A, "3159990001"), 200, "búsqueda en A");
    expect(inA.results.map((item) => item.contact)).toEqual(["+573159990001"]);
    const inB = expectStatus(await search(clients.B, "3159990001"), 200, "búsqueda en B");
    expect(inB.results).toEqual([]);
  });

  test("un estado que entra por el número de A con el id de un mensaje de B no lo cambia; el de A sí", async () => {
    const statuses = (cmsId) => ({ messaging_product: "whatsapp", metadata: { phone_number_id: `SIM-${clinics.A.cliId}` }, statuses: [{ id: `SIM-${cmsId}`, status: "read", timestamp: String(Math.floor(Date.now() / 1000)) }] });
    expect((await postWhatsappWebhook(server.baseUrl, statuses(clinics.B.replyCmsId))).status).toBe(200);
    expect((await postWhatsappWebhook(server.baseUrl, statuses(clinics.A.replyCmsId))).status).toBe(200);
    const stateOf = async (client, clinic) => {
      const detail = expectStatus(await client.get("/clinical/conversations/get_conversation", { cnvId: clinic.cnvId }), 200, "conversación");
      return detail.messages.find((message) => message.cmsId === clinic.replyCmsId)?.state;
    };
    expect(await stateOf(clients.B, clinics.B)).toBe("DELIVERED");
    expect(await stateOf(clients.A, clinics.A)).toBe("READ");
  });

  test("sin firma responde 401 y un número desconocido se descarta sin crear nada", async () => {
    const value = whatsappInbound(`SIM-${clinics.B.cliId}`, { from: "573159990002", id: `wamid.SIN-FIRMA-${Date.now()}`, type: "text", text: { body: "Sin firma" } });
    expect((await postWhatsappWebhook(server.baseUrl, value, { signed: false })).status).toBe(401);
    const unknown = whatsappInbound("999999999", { from: "573159990002", id: `wamid.DESCONOCIDO-${Date.now()}`, type: "text", text: { body: "Número desconocido" } });
    expect((await postWhatsappWebhook(server.baseUrl, unknown)).status).toBe(200);
    for (const client of [clients.A, clients.B]) expect(expectStatus(await search(client, "3159990002"), 200, "búsqueda").results).toEqual([]);
  });
});

describe("Archivos en el disco (DEC-049)", () => {
  test("cada clínica guarda sus archivos en su propia carpeta de FILES_DIR, nombrada con su cliId", () => {
    const folders = readdirSync(process.env.FILES_DIR);
    expect(folders).toEqual(expect.arrayContaining([clinics.A.cliId, clinics.B.cliId]));
    const filesOf = (cliId) => readdirSync(`${process.env.FILES_DIR}/${cliId}`, { recursive: true }).map(String);
    const namesA = filesOf(clinics.A.cliId).join(" ");
    expect(namesA).toContain(clinics.A.attId);
    expect([clinics.B.attId, clinics.B.petAttId, clinics.B.photoAttId].filter((id) => namesA.includes(id))).toEqual([]);
  });
});

describe("Suspensión de una clínica", () => {
  test("suspender B cierra sus sesiones e impide su ingreso; A sigue igual; al reactivarla vuelve a entrar con sus datos", async () => {
    expectStatus(await platform.put("/platform/clinics/change_status_clinic", { cliId: clinics.B.cliId, staId: 2 }), 200, "suspender B");

    expect((await clients.B.post("/clinical/owners/pagination_owners", {})).status).toBe(401);
    const blocked = createClient(server.baseUrl, "B suspendida");
    expect((await blocked.login(clinics.B.adminEmail, NEW_ADMIN_PASSWORD)).status).toBe(401);
    expect((await clients.A.post("/clinical/owners/pagination_owners", {})).status).toBe(200);

    expectStatus(await platform.put("/platform/clinics/change_status_clinic", { cliId: clinics.B.cliId, staId: 1 }), 200, "reactivar B");

    const again = createClient(server.baseUrl, "B reactivada");
    expectStatus(await again.login(clinics.B.adminEmail, NEW_ADMIN_PASSWORD), 200, "login de B reactivada");
    expectStatus(await again.get("/clinical/owners/get_owner", { ownId: clinics.B.ownId }), 200, "propietario de B tras reactivar");
  });
});

// El límite general de /api es de 1000 peticiones cada 5 minutos por IP (rateLimit.middleware.js) y aquí
// todas salen de 127.0.0.1. Si la suite crece hasta acercarse, las pruebas empezarían a fallar con 429.
test("la corrida completa queda por debajo del límite de peticiones de la API", () => {
  expect(totalRequests()).toBeLessThan(900);
});
