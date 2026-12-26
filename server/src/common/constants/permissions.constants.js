// Catálogo único de per_id (ADR-0003, decisión 7). El cliente no tiene copia: lo lee en runtime
// con GET /api/security/permissions/get_catalog.
//
// Un permiso nuevo se agrega aquí, en una migración database/migrations/NNNN_*.sql y en
// server/prisma/seed.js (y se otorga al perfil Administrador en el seed). Los ids no se renumeran
// ni se reutilizan. Rangos: 1-9 app, 10-49 security; los módulos del dominio empiezan en 100 (DEC-043); 260-269 desparasitación (ADR-0021); 270-279 adjuntos (ADR-0020); 300-309 agenda, 310-319 recordatorios (ADR-0018) y 320-329 horarios (ADR-0019) y 330-339 bandeja de WhatsApp (ADR-0023); 400-419 inventory (ADR-0016); 500-549 caja y facturación (ADR-0017); 900-999 platform (ADR-0015).
// La ruta del objeto (security.users.view) es el per_key de tbl_permissions.

export const PERMISSIONS = Object.freeze({
  app: Object.freeze({
    dashboard: Object.freeze({ view: 1 }),
  }),
  admin: Object.freeze({
    clinicSettings: Object.freeze({ view: 100, edit: 101 }),
    species: Object.freeze({ view: 110, create: 111, edit: 112, delete: 113, changeStatus: 114 }),
    breeds: Object.freeze({ view: 120, create: 121, edit: 122, delete: 123, changeStatus: 124 }),
    vaccines: Object.freeze({ view: 130, create: 131, edit: 132, delete: 133, changeStatus: 134 }),
    services: Object.freeze({ view: 500, create: 501, edit: 502, delete: 503, changeStatus: 504 }),
    municipalities: Object.freeze({ view: 505, create: 506, edit: 507, delete: 508, changeStatus: 509 }),
  }),
  clinical: Object.freeze({
    owners: Object.freeze({ view: 200, create: 201, edit: 202, delete: 203, changeStatus: 204, consent: 205 }),
    pets: Object.freeze({ view: 210, create: 211, edit: 212, delete: 213, changeStatus: 214, deceased: 215 }),
    clinicalRecords: Object.freeze({ view: 220, void: 221 }),
    consultations: Object.freeze({ view: 230, create: 231, edit: 232, close: 233, correct: 234 }),
    vaccinations: Object.freeze({ view: 240, create: 241, edit: 242, close: 243, correct: 244, printCard: 245 }),
    prescriptions: Object.freeze({ view: 250, create: 251, edit: 252, close: 253, correct: 254, print: 255 }),
    dewormings: Object.freeze({ view: 260, create: 261, edit: 262, close: 263, correct: 264 }),
    attachments: Object.freeze({ view: 270, upload: 271, void: 272 }),
    appointments: Object.freeze({ view: 300, create: 301, edit: 302, confirm: 303, attend: 304, noShow: 305, cancel: 306, outsideHours: 307, checkIn: 308 }),
    reminders: Object.freeze({ view: 310, resend: 311, settings: 312 }),
    schedules: Object.freeze({ view: 320, editClinic: 321, editVet: 322, editOwn: 323 }),
    conversations: Object.freeze({ view: 330, reply: 331, manage: 332, settings: 333 }),
  }),
  inventory: Object.freeze({
    products: Object.freeze({ view: 400, create: 401, edit: 402, changeStatus: 403 }),
    movements: Object.freeze({ view: 410 }),
    entries: Object.freeze({ create: 411, void: 412, import: 415 }),
    exits: Object.freeze({ create: 413 }),
    adjustments: Object.freeze({ create: 414 }),
  }),
  billing: Object.freeze({
    sales: Object.freeze({ view: 510, create: 511, confirm: 512, discount: 513 }),
    creditNotes: Object.freeze({ create: 514 }),
    cash: Object.freeze({ operate: 520, manage: 521 }),
    documents: Object.freeze({ resend: 530 }),
    settings: Object.freeze({ view: 540, edit: 541 }),
  }),
  platform: Object.freeze({
    clinics: Object.freeze({ view: 900, create: 901, edit: 902, suspend: 903 }),
  }),
  security: Object.freeze({
    users: Object.freeze({ view: 10, create: 11, edit: 12, delete: 13, changeStatus: 14, assign: 15 }),
    profiles: Object.freeze({ view: 20, create: 21, edit: 22, delete: 23, changeStatus: 24, assign: 25 }),
  }),
});

/** Lista plana [{ perId, perKey }] para comparar con la BD y con el seed. */
export const flattenPermissions = (node = PERMISSIONS, prefix = "") =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === "number" ? [{ perId: value, perKey: `${prefix}${key}` }] : flattenPermissions(value, `${prefix}${key}.`)
  );
