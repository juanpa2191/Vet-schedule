// Seed idempotente (DATABASE_STANDARD, regla 13): repara catálogos de una BD existente con upsert.
// Una instalación nueva los recibe por las migraciones SQL; este archivo debe coincidir con ellas
// (test/prisma/seed.test.js lo verifica contra permissions.constants.js y status.constants.js).
//
// - El perfil Administrador (ADMIN_PROFILE_ID, id fijo de 0003_seed_admin_profile.sql) recibe TODOS los permisos que existen (ADR-0003, decisión 8).
// - Los permisos `view` van a todos los perfiles; los de gestión, solo al administrador (ENDPOINT_STANDARD, paso 2).
// - El primer usuario se crea solo si tbl_users está vacía, con SEED_ADMIN_* del .env.
//
// `node prisma/seed.js` o `npm run db:seed`. En desarrollo lo corre server.js al arrancar (DEC-037).
import "../src/bootstrap/loadEnv.js";
import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { STATUS } from "../src/common/constants/status.constants.js";
import { flattenPermissions } from "../src/common/constants/permissions.constants.js";
import { newId } from "../src/common/utils/id.utils.js";

/** Id fijo del perfil Administrador: el mismo que siembra 0003_seed_admin_profile.sql (ADR-0014). */
export const ADMIN_PROFILE_ID = "00000000-0000-7000-8000-000000000001";

/** Clínica única de la v1, sembrada por 0004_clinics.sql (ADR-0005). */
export const DEFAULT_CLINIC_ID = "00000000-0000-7000-8000-0000000000c1";

/**
 * Perfiles base además del Administrador (ADR-0005, decisión 3), con los permisos que reciben al
 * crearse. Coinciden con 0008_seed_vet_aux_profiles.sql.
 */
export const SEED_PROFILES = Object.freeze([
  {
    pro_id: "00000000-0000-7000-8000-000000000002",
    pro_name: "Veterinario",
    pro_description: "Atiende pacientes y firma los registros clínicos",
    perIds: [1, 100, 110, 120, 130, 200, 201, 202, 205, 210, 211, 212, 215, 220, 221, 230, 231, 232, 233, 234, 240, 241, 242, 243, 244, 250, 251, 252, 253, 254, 255, 300, 301, 302, 303, 304, 305, 306],
  },
  {
    pro_id: "00000000-0000-7000-8000-000000000003",
    pro_name: "Auxiliar",
    pro_description: "Recepción, agenda y apoyo en la atención",
    perIds: [1, 100, 110, 120, 130, 200, 201, 202, 205, 210, 211, 212, 220, 230, 240, 241, 250, 255, 300, 301, 302, 303, 305, 306],
  },
]);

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
  { pag_id: 200, pag_parent: null, pag_name: "Pacientes", pag_url: null, pag_icon: null, pag_order: 20, pag_type: "group" },
  { pag_id: 201, pag_parent: 200, pag_name: "Propietarios", pag_url: "/clinical/owners", pag_icon: "People", pag_order: 1, pag_type: "item" },
  { pag_id: 210, pag_parent: 200, pag_name: "Mascotas", pag_url: "/clinical/pets", pag_icon: "Pets", pag_order: 2, pag_type: "item" },
  { pag_id: 300, pag_parent: 200, pag_name: "Agenda", pag_url: "/clinical/appointments", pag_icon: "CalendarMonth", pag_order: 0, pag_type: "item" },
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
  { per_id: 250, pag_id: 210, per_key: "clinical.prescriptions.view", per_name: "Ver fórmulas médicas" },
  { per_id: 251, pag_id: 210, per_key: "clinical.prescriptions.create", per_name: "Crear fórmulas médicas" },
  { per_id: 252, pag_id: 210, per_key: "clinical.prescriptions.edit", per_name: "Editar fórmulas abiertas" },
  { per_id: 253, pag_id: 210, per_key: "clinical.prescriptions.close", per_name: "Cerrar fórmulas médicas" },
  { per_id: 254, pag_id: 210, per_key: "clinical.prescriptions.correct", per_name: "Corregir fórmulas cerradas" },
  { per_id: 255, pag_id: 210, per_key: "clinical.prescriptions.print", per_name: "Imprimir fórmulas médicas" },
  { per_id: 300, pag_id: 300, per_key: "clinical.appointments.view", per_name: "Ver la agenda" },
  { per_id: 301, pag_id: 300, per_key: "clinical.appointments.create", per_name: "Agendar citas" },
  { per_id: 302, pag_id: 300, per_key: "clinical.appointments.edit", per_name: "Editar y reprogramar citas" },
  { per_id: 303, pag_id: 300, per_key: "clinical.appointments.confirm", per_name: "Confirmar citas" },
  { per_id: 304, pag_id: 300, per_key: "clinical.appointments.attend", per_name: "Atender citas" },
  { per_id: 305, pag_id: 300, per_key: "clinical.appointments.noShow", per_name: "Marcar inasistencia" },
  { per_id: 306, pag_id: 300, per_key: "clinical.appointments.cancel", per_name: "Cancelar citas" },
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

const seedProfiles = async (prisma, newPermissionIds) => {
  await prisma.tbl_profiles.upsert({
    where: { pro_id: ADMIN_PROFILE_ID },
    create: { pro_id: ADMIN_PROFILE_ID, pro_name: "Administrador", pro_description: "Acceso total al sistema", sta_id: STATUS.ACTIVE.id },
    update: {},
  });
  // Todo permiso que exista, al administrador.
  await prisma.tbl_profile_permissions.createMany({
    data: SEED_PERMISSIONS.map((p) => ({ pro_id: ADMIN_PROFILE_ID, per_id: p.per_id })),
    skipDuplicates: true,
  });
  // Perfiles base: se crean si faltan, con sus permisos solo al crearse (no se repone lo que un
  // administrador quitó después).
  for (const { perIds, ...profile } of SEED_PROFILES) {
    const exists = await prisma.tbl_profiles.findUnique({ where: { pro_id: profile.pro_id }, select: { pro_id: true } });
    if (exists) continue;
    await prisma.tbl_profiles.create({ data: { ...profile, sta_id: STATUS.ACTIVE.id } });
    await prisma.tbl_profile_permissions.createMany({ data: perIds.map((perId) => ({ pro_id: profile.pro_id, per_id: perId })), skipDuplicates: true });
  }
  // Un `view` NUEVO va a todos los perfiles existentes (decisión explícita por permiso: bajo riesgo).
  // Solo al aparecer: el seed corre en cada arranque de desarrollo y no debe deshacer lo que un
  // administrador quitó después.
  const viewIds = SEED_PERMISSIONS.filter((p) => isViewPermission(p.per_key) && newPermissionIds.includes(p.per_id)).map((p) => p.per_id);
  if (viewIds.length === 0) return;
  const profiles = await prisma.tbl_profiles.findMany({ where: { sta_id: { not: STATUS.DELETED.id } }, select: { pro_id: true } });
  await prisma.tbl_profile_permissions.createMany({
    data: profiles.flatMap((profile) => viewIds.map((perId) => ({ pro_id: profile.pro_id, per_id: perId }))),
    skipDuplicates: true,
  });
};

const seedAdminUser = async (prisma, log) => {
  if ((await prisma.tbl_users.count()) > 0) return;
  const email = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "";
  if (!email || password.length < 8) {
    throw new Error("No hay usuarios y faltan SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (mínimo 8 caracteres) en server/.env.");
  }
  await prisma.tbl_users.create({
    data: {
      use_id: newId(),
      use_name: process.env.SEED_ADMIN_NAME || "Administrador",
      use_lastname: process.env.SEED_ADMIN_LASTNAME || "Sistema",
      use_email: email,
      use_password: await bcrypt.hash(password, 10),
      pro_id: ADMIN_PROFILE_ID,
      cli_id: DEFAULT_CLINIC_ID,
      sta_id: STATUS.ACTIVE.id,
    },
  });
  log(`Usuario administrador creado: ${email} (contraseña en SEED_ADMIN_PASSWORD de server/.env).`);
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

export const runSeed = async (prisma, { log = console.log } = {}) => {
  assertSeedMatchesConstants();
  const newPermissionIds = await seedCatalogs(prisma);
  await seedProfiles(prisma, newPermissionIds);
  await seedAdminUser(prisma, log);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { prisma } = await import("../src/common/configs/prismaClient.js");
  try {
    await runSeed(prisma);
    console.log("Seed aplicado.");
  } finally {
    await prisma.$disconnect();
  }
}
