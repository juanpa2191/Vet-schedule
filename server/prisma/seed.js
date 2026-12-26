// Seed idempotente (DATABASE_STANDARD, regla 13): repara catálogos de una BD existente con upsert.
// Una instalación nueva los recibe por las migraciones SQL; este archivo debe coincidir con ellas
// (test/prisma/seed.test.js lo verifica contra permissions.constants.js y status.constants.js).
//
// - El perfil Administrador de cada clínica (pro_base_key ADMIN) recibe todos los permisos de clínica (ADR-0003, decisión 8);
//   los de la plataforma solo los tiene el perfil de la plataforma (ADR-0015).
// - Los permisos `view` van a todos los perfiles; los de gestión, solo al administrador (ENDPOINT_STANDARD, paso 2).
// - El primer usuario de la primera clínica se crea si esa clínica no tiene usuarios (SEED_ADMIN_*), y el
//   de la plataforma si la plataforma no tiene (SEED_PLATFORM_*, opcional).
//
// `node prisma/seed.js` o `npm run db:seed`. En desarrollo lo corre server.js al arrancar (DEC-037).
import "../src/bootstrap/loadEnv.js";
import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { STATUS } from "../src/common/constants/status.constants.js";
import { flattenPermissions } from "../src/common/constants/permissions.constants.js";
import { newId } from "../src/common/utils/id.utils.js";
import { runWithoutClinicScope } from "../src/common/services/clinicScope.service.js";
import {
  ADMIN_PROFILE_DESCRIPTION,
  ADMIN_PROFILE_NAME,
  BASE_CLINIC_PROFILES,
  BASE_PROFILE_KEYS,
  PLATFORM_CLINIC_ID,
  PLATFORM_PROFILE_ID,
  PLATFORM_PROFILE_PERMISSION_IDS,
  clinicAdminPermissionIds,
  isPlatformOnlyPermission,
} from "../src/common/constants/platform.constants.js";

/** Id fijo del perfil Administrador: el mismo que siembra 0003_seed_admin_profile.sql (ADR-0014). */
export const ADMIN_PROFILE_ID = "00000000-0000-7000-8000-000000000001";

/** Clínica única de la v1, sembrada por 0004_clinics.sql (ADR-0005). */
export const DEFAULT_CLINIC_ID = "00000000-0000-7000-8000-0000000000c1";

/**
 * Perfiles base de la primera clínica además del Administrador (ADR-0005, decisión 3), con los permisos
 * que reciben al crearse. Coinciden con 0008_seed_vet_aux_profiles.sql. La fuente es platform.constants.js.
 */
export const SEED_PROFILES = BASE_CLINIC_PROFILES;

export const SEED_PAGES = Object.freeze([
  { pag_id: 1, pag_parent: null, pag_name: "General", pag_url: null, pag_icon: null, pag_order: 1, pag_type: "group" },
  { pag_id: 2, pag_parent: 1, pag_name: "Inicio", pag_url: "/dashboard", pag_icon: "Home", pag_order: 1, pag_type: "item" },
  { pag_id: 10, pag_parent: null, pag_name: "Seguridad", pag_url: null, pag_icon: null, pag_order: 90, pag_type: "group" },
  { pag_id: 11, pag_parent: 10, pag_name: "Usuarios", pag_url: "/security/users", pag_icon: "People", pag_order: 1, pag_type: "item" },
  { pag_id: 12, pag_parent: 10, pag_name: "Perfiles", pag_url: "/security/profiles", pag_icon: "Badge", pag_order: 2, pag_type: "item" },
  { pag_id: 100, pag_parent: null, pag_name: "Administración", pag_url: null, pag_icon: null, pag_order: 80, pag_type: "group" },
  { pag_id: 101, pag_parent: 100, pag_name: "Datos de la clínica", pag_url: "/admin/clinicSettings", pag_icon: "Store", pag_order: 1, pag_type: "item" },
  { pag_id: 102, pag_parent: 100, pag_name: "Especies", pag_url: "/admin/species", pag_icon: "Pets", pag_order: 2, pag_type: "item" },
  { pag_id: 103, pag_parent: 100, pag_name: "Razas", pag_url: "/admin/breeds", pag_icon: "Category", pag_order: 3, pag_type: "item" },
  { pag_id: 104, pag_parent: 100, pag_name: "Vacunas", pag_url: "/admin/vaccines", pag_icon: "Vaccines", pag_order: 4, pag_type: "item" },
  { pag_id: 502, pag_parent: 100, pag_name: "Servicios", pag_url: "/admin/services", pag_icon: "MedicalServices", pag_order: 5, pag_type: "item" },
  { pag_id: 506, pag_parent: 100, pag_name: "Municipios", pag_url: "/admin/municipalities", pag_icon: "Place", pag_order: 6, pag_type: "item" },
  { pag_id: 200, pag_parent: null, pag_name: "Pacientes", pag_url: null, pag_icon: null, pag_order: 20, pag_type: "group" },
  { pag_id: 201, pag_parent: 200, pag_name: "Propietarios", pag_url: "/clinical/owners", pag_icon: "People", pag_order: 1, pag_type: "item" },
  { pag_id: 210, pag_parent: 200, pag_name: "Mascotas", pag_url: "/clinical/pets", pag_icon: "Pets", pag_order: 2, pag_type: "item" },
  { pag_id: 300, pag_parent: 200, pag_name: "Agenda", pag_url: "/clinical/appointments", pag_icon: "CalendarMonth", pag_order: 0, pag_type: "item" },
  { pag_id: 309, pag_parent: 200, pag_name: "Sala de espera", pag_url: "/clinical/waitingRoom", pag_icon: "EventSeat", pag_order: 0, pag_type: "item" },
  { pag_id: 310, pag_parent: 200, pag_name: "Recordatorios", pag_url: "/clinical/reminders", pag_icon: "NotificationsActive", pag_order: 4, pag_type: "item" },
  { pag_id: 320, pag_parent: 200, pag_name: "Horarios", pag_url: "/clinical/schedules", pag_icon: "Schedule", pag_order: 3, pag_type: "item" },
  { pag_id: 330, pag_parent: 200, pag_name: "WhatsApp", pag_url: "/clinical/conversations", pag_icon: "WhatsApp", pag_order: 0, pag_type: "item" },
  { pag_id: 400, pag_parent: null, pag_name: "Inventario", pag_url: null, pag_icon: null, pag_order: 30, pag_type: "group" },
  { pag_id: 401, pag_parent: 400, pag_name: "Productos", pag_url: "/inventory/products", pag_icon: "Inventory2", pag_order: 1, pag_type: "item" },
  { pag_id: 410, pag_parent: 400, pag_name: "Entradas", pag_url: "/inventory/entries", pag_icon: "LocalShipping", pag_order: 2, pag_type: "item" },
  { pag_id: 411, pag_parent: 400, pag_name: "Movimientos", pag_url: "/inventory/movements", pag_icon: "SwapVert", pag_order: 3, pag_type: "item" },
  { pag_id: 500, pag_parent: null, pag_name: "Caja", pag_url: null, pag_icon: null, pag_order: 35, pag_type: "group" },
  { pag_id: 501, pag_parent: 500, pag_name: "Caja", pag_url: "/billing/cashSessions", pag_icon: "PointOfSale", pag_order: 1, pag_type: "item" },
  { pag_id: 510, pag_parent: 500, pag_name: "Ventas", pag_url: "/billing/sales", pag_icon: "ReceiptLong", pag_order: 2, pag_type: "item" },
  { pag_id: 540, pag_parent: 500, pag_name: "Facturación", pag_url: "/billing/billingSettings", pag_icon: "RequestQuote", pag_order: 3, pag_type: "item" },
  { pag_id: 900, pag_parent: null, pag_name: "Plataforma", pag_url: null, pag_icon: null, pag_order: 95, pag_type: "group" },
  { pag_id: 901, pag_parent: 900, pag_name: "Clínicas", pag_url: "/platform/clinics", pag_icon: "Domain", pag_order: 1, pag_type: "item" },
]);

/** per_key coincide con la ruta en PERMISSIONS; pag_id, la página donde se administra. */
export const SEED_PERMISSIONS = Object.freeze([
  { per_id: 1, pag_id: 2, per_key: "app.dashboard.view", per_name: "Ver inicio" },
  { per_id: 10, pag_id: 11, per_key: "security.users.view", per_name: "Ver usuarios" },
  { per_id: 11, pag_id: 11, per_key: "security.users.create", per_name: "Crear usuarios" },
  { per_id: 12, pag_id: 11, per_key: "security.users.edit", per_name: "Editar usuarios" },
  { per_id: 13, pag_id: 11, per_key: "security.users.delete", per_name: "Eliminar usuarios" },
  { per_id: 14, pag_id: 11, per_key: "security.users.changeStatus", per_name: "Activar o desactivar usuarios" },
  { per_id: 15, pag_id: 11, per_key: "security.users.assign", per_name: "Asignar permisos a usuarios" },
  { per_id: 20, pag_id: 12, per_key: "security.profiles.view", per_name: "Ver perfiles" },
  { per_id: 21, pag_id: 12, per_key: "security.profiles.create", per_name: "Crear perfiles" },
  { per_id: 22, pag_id: 12, per_key: "security.profiles.edit", per_name: "Editar perfiles" },
  { per_id: 23, pag_id: 12, per_key: "security.profiles.delete", per_name: "Eliminar perfiles" },
  { per_id: 24, pag_id: 12, per_key: "security.profiles.changeStatus", per_name: "Activar o desactivar perfiles" },
  { per_id: 25, pag_id: 12, per_key: "security.profiles.assign", per_name: "Asignar permisos a perfiles" },
  { per_id: 100, pag_id: 101, per_key: "admin.clinicSettings.view", per_name: "Ver los datos de la clínica" },
  { per_id: 101, pag_id: 101, per_key: "admin.clinicSettings.edit", per_name: "Editar los datos de la clínica" },
  { per_id: 110, pag_id: 102, per_key: "admin.species.view", per_name: "Ver especies" },
  { per_id: 111, pag_id: 102, per_key: "admin.species.create", per_name: "Crear especies" },
  { per_id: 112, pag_id: 102, per_key: "admin.species.edit", per_name: "Editar especies" },
  { per_id: 113, pag_id: 102, per_key: "admin.species.delete", per_name: "Eliminar especies" },
  { per_id: 114, pag_id: 102, per_key: "admin.species.changeStatus", per_name: "Activar o desactivar especies" },
  { per_id: 120, pag_id: 103, per_key: "admin.breeds.view", per_name: "Ver razas" },
  { per_id: 121, pag_id: 103, per_key: "admin.breeds.create", per_name: "Crear razas" },
  { per_id: 122, pag_id: 103, per_key: "admin.breeds.edit", per_name: "Editar razas" },
  { per_id: 123, pag_id: 103, per_key: "admin.breeds.delete", per_name: "Eliminar razas" },
  { per_id: 124, pag_id: 103, per_key: "admin.breeds.changeStatus", per_name: "Activar o desactivar razas" },
  { per_id: 130, pag_id: 104, per_key: "admin.vaccines.view", per_name: "Ver vacunas" },
  { per_id: 131, pag_id: 104, per_key: "admin.vaccines.create", per_name: "Crear vacunas" },
  { per_id: 132, pag_id: 104, per_key: "admin.vaccines.edit", per_name: "Editar vacunas" },
  { per_id: 133, pag_id: 104, per_key: "admin.vaccines.delete", per_name: "Eliminar vacunas" },
  { per_id: 134, pag_id: 104, per_key: "admin.vaccines.changeStatus", per_name: "Activar o desactivar vacunas" },
  { per_id: 200, pag_id: 201, per_key: "clinical.owners.view", per_name: "Ver propietarios" },
  { per_id: 201, pag_id: 201, per_key: "clinical.owners.create", per_name: "Crear propietarios" },
  { per_id: 202, pag_id: 201, per_key: "clinical.owners.edit", per_name: "Editar propietarios" },
  { per_id: 203, pag_id: 201, per_key: "clinical.owners.delete", per_name: "Eliminar propietarios" },
  { per_id: 204, pag_id: 201, per_key: "clinical.owners.changeStatus", per_name: "Activar o desactivar propietarios" },
  { per_id: 205, pag_id: 201, per_key: "clinical.owners.consent", per_name: "Registrar o revocar el consentimiento de datos" },
  { per_id: 210, pag_id: 210, per_key: "clinical.pets.view", per_name: "Ver mascotas" },
  { per_id: 211, pag_id: 210, per_key: "clinical.pets.create", per_name: "Crear mascotas" },
  { per_id: 212, pag_id: 210, per_key: "clinical.pets.edit", per_name: "Editar mascotas" },
  { per_id: 213, pag_id: 210, per_key: "clinical.pets.delete", per_name: "Eliminar mascotas" },
  { per_id: 214, pag_id: 210, per_key: "clinical.pets.changeStatus", per_name: "Activar o desactivar mascotas" },
  { per_id: 215, pag_id: 210, per_key: "clinical.pets.deceased", per_name: "Registrar el fallecimiento" },
  { per_id: 220, pag_id: 210, per_key: "clinical.clinicalRecords.view", per_name: "Ver la historia clínica" },
  { per_id: 221, pag_id: 210, per_key: "clinical.clinicalRecords.void", per_name: "Anular un registro clínico" },
  { per_id: 230, pag_id: 210, per_key: "clinical.consultations.view", per_name: "Ver consultas" },
  { per_id: 231, pag_id: 210, per_key: "clinical.consultations.create", per_name: "Crear consultas" },
  { per_id: 232, pag_id: 210, per_key: "clinical.consultations.edit", per_name: "Editar consultas abiertas" },
  { per_id: 233, pag_id: 210, per_key: "clinical.consultations.close", per_name: "Cerrar consultas" },
  { per_id: 234, pag_id: 210, per_key: "clinical.consultations.correct", per_name: "Corregir consultas cerradas" },
  { per_id: 240, pag_id: 210, per_key: "clinical.vaccinations.view", per_name: "Ver vacunaciones" },
  { per_id: 241, pag_id: 210, per_key: "clinical.vaccinations.create", per_name: "Registrar vacunaciones" },
  { per_id: 242, pag_id: 210, per_key: "clinical.vaccinations.edit", per_name: "Editar vacunaciones abiertas" },
  { per_id: 243, pag_id: 210, per_key: "clinical.vaccinations.close", per_name: "Cerrar vacunaciones" },
  { per_id: 244, pag_id: 210, per_key: "clinical.vaccinations.correct", per_name: "Corregir vacunaciones cerradas" },
  { per_id: 245, pag_id: 210, per_key: "clinical.vaccinations.printCard", per_name: "Imprimir el carnet de vacunas" },
  { per_id: 250, pag_id: 210, per_key: "clinical.prescriptions.view", per_name: "Ver fórmulas médicas" },
  { per_id: 251, pag_id: 210, per_key: "clinical.prescriptions.create", per_name: "Crear fórmulas médicas" },
  { per_id: 252, pag_id: 210, per_key: "clinical.prescriptions.edit", per_name: "Editar fórmulas abiertas" },
  { per_id: 253, pag_id: 210, per_key: "clinical.prescriptions.close", per_name: "Cerrar fórmulas médicas" },
  { per_id: 254, pag_id: 210, per_key: "clinical.prescriptions.correct", per_name: "Corregir fórmulas cerradas" },
  { per_id: 255, pag_id: 210, per_key: "clinical.prescriptions.print", per_name: "Imprimir fórmulas médicas" },
  { per_id: 260, pag_id: 210, per_key: "clinical.dewormings.view", per_name: "Ver desparasitaciones" },
  { per_id: 261, pag_id: 210, per_key: "clinical.dewormings.create", per_name: "Registrar desparasitaciones" },
  { per_id: 262, pag_id: 210, per_key: "clinical.dewormings.edit", per_name: "Editar desparasitaciones abiertas" },
  { per_id: 263, pag_id: 210, per_key: "clinical.dewormings.close", per_name: "Cerrar desparasitaciones" },
  { per_id: 264, pag_id: 210, per_key: "clinical.dewormings.correct", per_name: "Corregir desparasitaciones cerradas" },
  { per_id: 270, pag_id: 210, per_key: "clinical.attachments.view", per_name: "Ver y descargar adjuntos" },
  { per_id: 271, pag_id: 210, per_key: "clinical.attachments.upload", per_name: "Subir adjuntos" },
  { per_id: 272, pag_id: 210, per_key: "clinical.attachments.void", per_name: "Anular adjuntos" },
  { per_id: 300, pag_id: 300, per_key: "clinical.appointments.view", per_name: "Ver la agenda" },
  { per_id: 301, pag_id: 300, per_key: "clinical.appointments.create", per_name: "Agendar citas" },
  { per_id: 302, pag_id: 300, per_key: "clinical.appointments.edit", per_name: "Editar y reprogramar citas" },
  { per_id: 303, pag_id: 300, per_key: "clinical.appointments.confirm", per_name: "Confirmar citas" },
  { per_id: 304, pag_id: 300, per_key: "clinical.appointments.attend", per_name: "Atender citas" },
  { per_id: 305, pag_id: 300, per_key: "clinical.appointments.noShow", per_name: "Marcar inasistencia" },
  { per_id: 306, pag_id: 300, per_key: "clinical.appointments.cancel", per_name: "Cancelar citas" },
  { per_id: 307, pag_id: 300, per_key: "clinical.appointments.outsideHours", per_name: "Agendar fuera de horario (urgencia)" },
  { per_id: 308, pag_id: 300, per_key: "clinical.appointments.checkIn", per_name: "Registrar llegadas a la sala de espera" },
  { per_id: 310, pag_id: 310, per_key: "clinical.reminders.view", per_name: "Ver los recordatorios y su estado" },
  { per_id: 311, pag_id: 310, per_key: "clinical.reminders.resend", per_name: "Reenviar un recordatorio fallido o no enviar uno pendiente" },
  { per_id: 312, pag_id: 310, per_key: "clinical.reminders.settings", per_name: "Configurar los recordatorios, sus credenciales y la prueba de envío" },
  { per_id: 320, pag_id: 320, per_key: "clinical.schedules.view", per_name: "Ver horarios, cierres y ausencias" },
  { per_id: 321, pag_id: 320, per_key: "clinical.schedules.editClinic", per_name: "Editar el horario y los cierres de la clínica" },
  { per_id: 322, pag_id: 320, per_key: "clinical.schedules.editVet", per_name: "Editar el horario y las ausencias de cualquier veterinario" },
  { per_id: 323, pag_id: 320, per_key: "clinical.schedules.editOwn", per_name: "Editar su propio horario y sus ausencias" },
  { per_id: 330, pag_id: 330, per_key: "clinical.conversations.view", per_name: "Ver la bandeja de WhatsApp" },
  { per_id: 331, pag_id: 330, per_key: "clinical.conversations.reply", per_name: "Contestar por WhatsApp" },
  { per_id: 332, pag_id: 330, per_key: "clinical.conversations.manage", per_name: "Asignar, cerrar y ligar conversaciones" },
  { per_id: 333, pag_id: 330, per_key: "clinical.conversations.settings", per_name: "Conectar el número de WhatsApp" },
  { per_id: 400, pag_id: 401, per_key: "inventory.products.view", per_name: "Ver productos, lotes y stock" },
  { per_id: 401, pag_id: 401, per_key: "inventory.products.create", per_name: "Crear productos" },
  { per_id: 402, pag_id: 401, per_key: "inventory.products.edit", per_name: "Editar productos" },
  { per_id: 403, pag_id: 401, per_key: "inventory.products.changeStatus", per_name: "Activar o desactivar productos" },
  { per_id: 410, pag_id: 411, per_key: "inventory.movements.view", per_name: "Ver entradas y movimientos del inventario" },
  { per_id: 411, pag_id: 410, per_key: "inventory.entries.create", per_name: "Registrar entradas de compra" },
  { per_id: 412, pag_id: 410, per_key: "inventory.entries.void", per_name: "Anular entradas de compra" },
  { per_id: 413, pag_id: 401, per_key: "inventory.exits.create", per_name: "Registrar salidas: uso en paciente, consumo y entrega" },
  { per_id: 414, pag_id: 401, per_key: "inventory.adjustments.create", per_name: "Registrar ajustes por conteo y bajas" },
  { per_id: 415, pag_id: 410, per_key: "inventory.entries.import", per_name: "Cargar el inventario inicial desde Excel" },
  { per_id: 500, pag_id: 502, per_key: "admin.services.view", per_name: "Ver servicios cobrables" },
  { per_id: 501, pag_id: 502, per_key: "admin.services.create", per_name: "Crear servicios cobrables" },
  { per_id: 502, pag_id: 502, per_key: "admin.services.edit", per_name: "Editar servicios cobrables" },
  { per_id: 503, pag_id: 502, per_key: "admin.services.delete", per_name: "Eliminar servicios cobrables" },
  { per_id: 504, pag_id: 502, per_key: "admin.services.changeStatus", per_name: "Activar o desactivar servicios cobrables" },
  { per_id: 505, pag_id: 506, per_key: "admin.municipalities.view", per_name: "Ver municipios" },
  { per_id: 506, pag_id: 506, per_key: "admin.municipalities.create", per_name: "Crear municipios" },
  { per_id: 507, pag_id: 506, per_key: "admin.municipalities.edit", per_name: "Editar municipios" },
  { per_id: 508, pag_id: 506, per_key: "admin.municipalities.delete", per_name: "Eliminar municipios" },
  { per_id: 509, pag_id: 506, per_key: "admin.municipalities.changeStatus", per_name: "Activar o desactivar municipios" },
  { per_id: 510, pag_id: 510, per_key: "billing.sales.view", per_name: "Ver ventas, recibos, facturas y su estado" },
  { per_id: 511, pag_id: 510, per_key: "billing.sales.create", per_name: "Armar y editar ventas abiertas" },
  { per_id: 512, pag_id: 510, per_key: "billing.sales.confirm", per_name: "Cobrar ventas" },
  { per_id: 513, pag_id: 510, per_key: "billing.sales.discount", per_name: "Aplicar descuentos" },
  { per_id: 514, pag_id: 510, per_key: "billing.creditNotes.create", per_name: "Registrar notas crédito y reembolsos" },
  { per_id: 520, pag_id: 501, per_key: "billing.cash.operate", per_name: "Abrir, mover y cerrar el propio turno de caja" },
  { per_id: 521, pag_id: 501, per_key: "billing.cash.manage", per_name: "Ver todos los turnos y cerrar el de otra persona" },
  { per_id: 530, pag_id: 510, per_key: "billing.documents.resend", per_name: "Reenviar documentos electrónicos" },
  { per_id: 540, pag_id: 540, per_key: "billing.settings.view", per_name: "Ver la configuración de facturación" },
  { per_id: 541, pag_id: 540, per_key: "billing.settings.edit", per_name: "Editar datos fiscales, numeración y proveedor" },
  { per_id: 900, pag_id: 901, per_key: "platform.clinics.view", per_name: "Ver las clínicas de la plataforma" },
  { per_id: 901, pag_id: 901, per_key: "platform.clinics.create", per_name: "Crear clínicas" },
  { per_id: 902, pag_id: 901, per_key: "platform.clinics.edit", per_name: "Editar clínicas" },
  { per_id: 903, pag_id: 901, per_key: "platform.clinics.suspend", per_name: "Suspender o reactivar clínicas" },
]);

/** Qué permiso hace visible cada página del menú. */
export const SEED_PAGE_PERMISSIONS = Object.freeze([
  { pag_id: 2, per_id: 1 },
  { pag_id: 11, per_id: 10 },
  { pag_id: 12, per_id: 20 },
  { pag_id: 101, per_id: 100 },
  { pag_id: 102, per_id: 110 },
  { pag_id: 103, per_id: 120 },
  { pag_id: 104, per_id: 130 },
  { pag_id: 201, per_id: 200 },
  { pag_id: 210, per_id: 210 },
  { pag_id: 300, per_id: 300 },
  { pag_id: 309, per_id: 300 },
  { pag_id: 310, per_id: 310 },
  { pag_id: 320, per_id: 320 },
  { pag_id: 330, per_id: 330 },
  { pag_id: 401, per_id: 400 },
  { pag_id: 410, per_id: 410 },
  { pag_id: 411, per_id: 410 },
  { pag_id: 501, per_id: 520 },
  { pag_id: 501, per_id: 521 },
  { pag_id: 510, per_id: 510 },
  { pag_id: 540, per_id: 540 },
  { pag_id: 502, per_id: 500 },
  { pag_id: 506, per_id: 505 },
  { pag_id: 901, per_id: 900 },
]);

const isViewPermission = (perKey) => perKey.endsWith(".view");

/** Devuelve los per_id que no existían antes de este seed. */
const seedCatalogs = async (prisma) => {
  const existing = new Set((await prisma.tbl_permissions.findMany({ select: { per_id: true } })).map((p) => p.per_id));
  for (const status of Object.values(STATUS)) {
    await prisma.tbl_status.upsert({
      where: { sta_id: status.id },
      create: { sta_id: status.id, sta_key: status.key, sta_name: status.name },
      update: { sta_key: status.key, sta_name: status.name },
    });
  }
  // Padres antes que hijos (FK pag_parent).
  for (const page of [...SEED_PAGES].sort((a, b) => (a.pag_parent ?? 0) - (b.pag_parent ?? 0))) {
    await prisma.tbl_pages.upsert({ where: { pag_id: page.pag_id }, create: page, update: page });
  }
  for (const permission of SEED_PERMISSIONS) {
    await prisma.tbl_permissions.upsert({ where: { per_id: permission.per_id }, create: permission, update: permission });
  }
  await prisma.tbl_page_permissions.createMany({ data: [...SEED_PAGE_PERMISSIONS], skipDuplicates: true });
  return SEED_PERMISSIONS.map((p) => p.per_id).filter((perId) => !existing.has(perId));
};

const PLATFORM_CLINIC = Object.freeze({
  cli_id: PLATFORM_CLINIC_ID,
  cli_name: "Plataforma",
  cli_tax_id: "000000000-0",
  cli_address: "No aplica",
  cli_city: "Medellín",
  cli_phone: "+57 0000000",
  cli_timezone: "America/Bogota",
  sta_id: STATUS.ACTIVE.id,
});

const seedProfiles = async (prisma, newPermissionIds) => {
  await prisma.tbl_profiles.upsert({
    where: { pro_id: ADMIN_PROFILE_ID },
    create: {
      pro_id: ADMIN_PROFILE_ID,
      cli_id: DEFAULT_CLINIC_ID,
      pro_base_key: BASE_PROFILE_KEYS.ADMIN,
      pro_name: ADMIN_PROFILE_NAME,
      pro_description: ADMIN_PROFILE_DESCRIPTION,
      sta_id: STATUS.ACTIVE.id,
    },
    update: {},
  });
  // Todo permiso de clínica que exista, al Administrador de cada clínica (los de la plataforma, nunca).
  const clinicAdminIds = clinicAdminPermissionIds();
  const admins = await prisma.tbl_profiles.findMany({ where: { pro_base_key: BASE_PROFILE_KEYS.ADMIN }, select: { pro_id: true } });
  await prisma.tbl_profile_permissions.createMany({
    data: admins.flatMap((profile) => clinicAdminIds.map((perId) => ({ pro_id: profile.pro_id, per_id: perId }))),
    skipDuplicates: true,
  });
  // Perfiles base de la primera clínica: se crean si faltan, con sus permisos solo al crearse (no se
  // repone lo que un administrador quitó después).
  for (const { perIds, ...profile } of SEED_PROFILES) {
    const exists = await prisma.tbl_profiles.findUnique({ where: { pro_id: profile.pro_id }, select: { pro_id: true } });
    if (exists) continue;
    await prisma.tbl_profiles.create({ data: { ...profile, cli_id: DEFAULT_CLINIC_ID, sta_id: STATUS.ACTIVE.id } });
    await prisma.tbl_profile_permissions.createMany({ data: perIds.map((perId) => ({ pro_id: profile.pro_id, per_id: perId })), skipDuplicates: true });
  }
  // La plataforma (ADR-0015): su clínica reservada y su perfil, con sus permisos.
  await prisma.tbl_clinics.upsert({ where: { cli_id: PLATFORM_CLINIC_ID }, create: PLATFORM_CLINIC, update: {} });
  await prisma.tbl_profiles.upsert({
    where: { pro_id: PLATFORM_PROFILE_ID },
    create: {
      pro_id: PLATFORM_PROFILE_ID,
      cli_id: PLATFORM_CLINIC_ID,
      pro_base_key: BASE_PROFILE_KEYS.PLATFORM,
      pro_name: "Administrador de plataforma",
      pro_description: "Crea y administra las clínicas de la plataforma",
      sta_id: STATUS.ACTIVE.id,
    },
    update: {},
  });
  await prisma.tbl_profile_permissions.createMany({
    data: PLATFORM_PROFILE_PERMISSION_IDS.map((perId) => ({ pro_id: PLATFORM_PROFILE_ID, per_id: perId })),
    skipDuplicates: true,
  });
  // Un `view` NUEVO de clínica va a todos los perfiles de las clínicas (decisión explícita por permiso:
  // bajo riesgo). Solo al aparecer: el seed corre en cada arranque de desarrollo y no debe deshacer lo
  // que un administrador quitó después. Los de la plataforma no van a las clínicas.
  const viewIds = SEED_PERMISSIONS.filter(
    (p) => isViewPermission(p.per_key) && newPermissionIds.includes(p.per_id) && !isPlatformOnlyPermission(p.per_id)
  ).map((p) => p.per_id);
  if (viewIds.length === 0) return;
  const profiles = await prisma.tbl_profiles.findMany({
    where: { sta_id: { not: STATUS.DELETED.id }, cli_id: { not: PLATFORM_CLINIC_ID } },
    select: { pro_id: true },
  });
  await prisma.tbl_profile_permissions.createMany({
    data: profiles.flatMap((profile) => viewIds.map((perId) => ({ pro_id: profile.pro_id, per_id: perId }))),
    skipDuplicates: true,
  });
};

const createSeedUser = async (prisma, { prefix, proId, cliId, defaultName, defaultLastname }) => {
  const email = (process.env[`${prefix}_EMAIL`] || "").trim().toLowerCase();
  const password = process.env[`${prefix}_PASSWORD`] || "";
  if (!email || password.length < 8) return null;
  await prisma.tbl_users.create({
    data: {
      use_id: newId(),
      use_name: process.env[`${prefix}_NAME`] || defaultName,
      use_lastname: process.env[`${prefix}_LASTNAME`] || defaultLastname,
      use_email: email,
      use_password: await bcrypt.hash(password, 10),
      pro_id: proId,
      cli_id: cliId,
      sta_id: STATUS.ACTIVE.id,
    },
  });
  return email;
};

const seedAdminUser = async (prisma, log) => {
  if ((await prisma.tbl_users.count({ where: { cli_id: DEFAULT_CLINIC_ID } })) > 0) return;
  const email = await createSeedUser(prisma, {
    prefix: "SEED_ADMIN",
    proId: ADMIN_PROFILE_ID,
    cliId: DEFAULT_CLINIC_ID,
    defaultName: "Administrador",
    defaultLastname: "Sistema",
  });
  if (!email) {
    throw new Error("No hay usuarios y faltan SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (mínimo 8 caracteres) en server/.env.");
  }
  log(`Usuario administrador creado: ${email} (contraseña en SEED_ADMIN_PASSWORD de server/.env).`);
};

/** Primer usuario de la plataforma (ADR-0015): solo si la plataforma no tiene usuarios y el .env lo trae. */
const seedPlatformUser = async (prisma, log) => {
  if ((await prisma.tbl_users.count({ where: { cli_id: PLATFORM_CLINIC_ID } })) > 0) return;
  const email = await createSeedUser(prisma, {
    prefix: "SEED_PLATFORM",
    proId: PLATFORM_PROFILE_ID,
    cliId: PLATFORM_CLINIC_ID,
    defaultName: "Administrador",
    defaultLastname: "Plataforma",
  });
  log(
    email
      ? `Usuario de la plataforma creado: ${email} (contraseña en SEED_PLATFORM_PASSWORD de server/.env).`
      : "La plataforma no tiene usuarios: agrega SEED_PLATFORM_EMAIL y SEED_PLATFORM_PASSWORD a server/.env para crear el primero."
  );
};

/** Verifica que el seed y las constantes del servidor declaren los mismos permisos. */
export const assertSeedMatchesConstants = () => {
  const fromConstants = new Map(flattenPermissions().map((p) => [p.perId, p.perKey]));
  const mismatches = SEED_PERMISSIONS.filter((p) => fromConstants.get(p.per_id) !== p.per_key).map((p) => p.per_key);
  const missing = [...fromConstants.keys()].filter((perId) => !SEED_PERMISSIONS.some((p) => p.per_id === perId));
  if (mismatches.length || missing.length) {
    throw new Error(`seed.js y permissions.constants.js no coinciden: ${[...mismatches, ...missing].join(", ")}`);
  }
};

// El seed repara todas las clínicas: corre fuera del alcance de clínica (ADR-0015).
export const runSeed = (prisma, { log = console.log } = {}) =>
  runWithoutClinicScope(async () => {
    assertSeedMatchesConstants();
    const newPermissionIds = await seedCatalogs(prisma);
    await seedProfiles(prisma, newPermissionIds);
    await seedAdminUser(prisma, log);
    await seedPlatformUser(prisma, log);
  });

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { prisma } = await import("../src/common/configs/prismaClient.js");
  try {
    await runSeed(prisma);
    console.log("Seed aplicado.");
  } finally {
    await prisma.$disconnect();
  }
}
