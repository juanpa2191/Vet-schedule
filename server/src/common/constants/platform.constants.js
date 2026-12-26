// Varias clínicas (ADR-0015): la clínica reservada "Plataforma", los perfiles base que recibe cada
// clínica y lo que solo administra la plataforma. Una sola fuente para la semilla (prisma/seed.js) y
// para el alta de clínicas (platform/clinics); las migraciones 0025 y 0026 repiten los mismos ids.
import { PERMISSIONS, flattenPermissions } from "./permissions.constants.js";

/** Clínica reservada de la plataforma (0025_multi_clinic.sql): no atiende pacientes. */
export const PLATFORM_CLINIC_ID = "00000000-0000-7000-8000-0000000000f0";

/** Perfil "Administrador de plataforma" (0026_seed_platform.sql). */
export const PLATFORM_PROFILE_ID = "00000000-0000-7000-8000-0000000000f1";

/** Valores de tbl_profiles.pro_base_key (ck_profiles_base_key). */
export const BASE_PROFILE_KEYS = Object.freeze({ ADMIN: "ADMIN", VET: "VET", AUX: "AUX", PLATFORM: "PLATFORM" });

const { species, breeds, municipalities } = PERMISSIONS.admin;

/**
 * Permisos que solo tiene la plataforma (decisiones 4 y 6): gestionar especies y razas comunes y
 * administrar clínicas. Ningún perfil de una clínica los recibe.
 */
export const PLATFORM_ONLY_PERMISSION_IDS = Object.freeze([
  species.create,
  species.edit,
  species.delete,
  species.changeStatus,
  breeds.create,
  breeds.edit,
  breeds.delete,
  breeds.changeStatus,
  municipalities.create,
  municipalities.edit,
  municipalities.delete,
  municipalities.changeStatus,
  ...Object.values(PERMISSIONS.platform.clinics),
]);

const PLATFORM_ONLY = new Set(PLATFORM_ONLY_PERMISSION_IDS);

/** Todo permiso que existe, menos los de la plataforma: lo que recibe el Administrador de cada clínica. */
export const clinicAdminPermissionIds = () =>
  flattenPermissions()
    .map((p) => p.perId)
    .filter((perId) => !PLATFORM_ONLY.has(perId));

export const isPlatformOnlyPermission = (perId) => PLATFORM_ONLY.has(perId);

/** Perfil de la plataforma: inicio, sus usuarios y perfiles, especies y razas, y clínicas. */
export const PLATFORM_PROFILE_PERMISSION_IDS = Object.freeze([
  PERMISSIONS.app.dashboard.view,
  ...Object.values(PERMISSIONS.security.users),
  ...Object.values(PERMISSIONS.security.profiles),
  ...Object.values(species),
  ...Object.values(breeds),
  ...Object.values(municipalities),
  ...Object.values(PERMISSIONS.platform.clinics),
]);

/**
 * Perfiles Veterinario y Auxiliar de cada clínica (ADR-0005, decisión 3), con sus permisos. Los ids
 * fijos son los de la primera clínica (0008_seed_vet_aux_profiles.sql); una clínica nueva recibe ids
 * propios.
 */
export const BASE_CLINIC_PROFILES = Object.freeze([
  {
    pro_id: "00000000-0000-7000-8000-000000000002",
    pro_base_key: BASE_PROFILE_KEYS.VET,
    pro_name: "Veterinario",
    pro_description: "Atiende pacientes y firma los registros clínicos",
    perIds: [1, 100, 110, 120, 130, 200, 201, 202, 205, 210, 211, 212, 215, 220, 221, 230, 231, 232, 233, 234, 240, 241, 242, 243, 244, 245, 250, 251, 252, 253, 254, 255, 260, 261, 262, 263, 264, 270, 271, 272, 300, 301, 302, 303, 304, 305, 306, 307, 308, 310, 320, 323, 330, 331, 332, 400, 410, 413, 500, 505, 510, 511],
  },
  {
    pro_id: "00000000-0000-7000-8000-000000000003",
    pro_base_key: BASE_PROFILE_KEYS.AUX,
    pro_name: "Auxiliar",
    pro_description: "Recepción, agenda y apoyo en la atención",
    perIds: [1, 100, 110, 120, 130, 200, 201, 202, 205, 210, 211, 212, 220, 230, 240, 241, 245, 250, 255, 260, 261, 270, 271, 300, 301, 302, 303, 305, 306, 308, 310, 311, 320, 330, 331, 332, 400, 410, 411, 413, 500, 505, 510, 511, 512, 520, 530],
  },
]);

export const ADMIN_PROFILE_NAME = "Administrador";
export const ADMIN_PROFILE_DESCRIPTION = "Acceso total a la clínica";

/** Vacunas con las que arranca cada clínica nueva (las mismas de 0011_seed_vaccines.sql). */
export const BASE_VACCINES = Object.freeze([
  { vcn_name: "Rabia", spe_id: null, vcn_booster_days: 365 },
  { vcn_name: "Múltiple canina (moquillo, hepatitis, parvovirus, parainfluenza, leptospira)", spe_id: "00000000-0000-7000-8001-000000000001", vcn_booster_days: 365 },
  { vcn_name: "Tos de las perreras (Bordetella)", spe_id: "00000000-0000-7000-8001-000000000001", vcn_booster_days: 365 },
  { vcn_name: "Triple felina (rinotraqueítis, calicivirus, panleucopenia)", spe_id: "00000000-0000-7000-8001-000000000002", vcn_booster_days: 365 },
  { vcn_name: "Leucemia felina", spe_id: "00000000-0000-7000-8001-000000000002", vcn_booster_days: 365 },
]);
