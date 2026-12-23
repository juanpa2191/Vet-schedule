// Configuración de facturación de la clínica (ADR-0017, decisiones 9, 10, 14 y 15): datos fiscales,
// modo de documento (recibo interno o factura electrónica), numeraciones y proveedor con credenciales
// cifradas. Cada clínica tiene una fila (se crea la primera vez que se usa, con sus numeraciones
// internas RC y NC). El número de un documento se asigna con nextDocumentNumber, dentro de la
// transacción que lo emite y con la resolución bloqueada (RESOLUCION_FACTURACION).
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { dateOnlyToDate, toDateOnly } from "../../../common/utils/date.utils.js";
import { isUniqueViolation } from "../../../common/utils/dbErrors.utils.js";
import { httpError } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { decryptSecret, encryptSecret } from "../../../common/utils/secrets.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { providerFor, providerOptions } from "../electronicDocuments/providers.js";
import {
  DOC_MODES,
  ELECTRONIC_RESOLUTION_TYPES,
  INTERNAL_RANGE_TO,
  INTERNAL_RESOLUTIONS,
  isResolutionValidOn,
  missingFiscalData,
  nextInRange,
  rangesOverlap,
  resolutionWarnings,
  RESOLUTION_TYPES,
  responsibilitiesFromText,
  responsibilitiesToText,
  TAX_RESPONSIBILITIES,
} from "./billingSettingsTerms.js";

const AUDITED_FIELDS = Object.freeze([
  "bst_mode",
  "bst_legal_name",
  "bst_person_type",
  "bst_vat_responsible",
  "bst_tax_responsibilities",
  "mun_id",
  "bst_address",
  "bst_email",
  "bst_provider",
]);

const audit = (tx, entity, recordId, operation, ctx, changes) =>
  changes.length ? writeAudit(tx, { entity, recordId, operation, ctx, changes }) : Promise.resolve();

// ---------------------------------------------------------------------------------------------
// 1. Fila de la clínica y numeraciones internas.
// ---------------------------------------------------------------------------------------------

/**
 * Crea la configuración de la clínica y sus numeraciones internas si faltan. Dos peticiones a la vez
 * pueden intentarlo: la que pierde el UNIQUE (uq_billing_settings_clinic) sigue con lo que creó la otra.
 */
export const ensureBillingSetup = async (ctx) => {
  const existing = await prisma.tbl_billing_settings.findFirst({ where: { cli_id: ctx.cliId }, select: { bst_id: true } });
  if (existing) return;
  try {
    await withTransaction(async (tx) => {
      await tx.tbl_billing_settings.create({ data: { bst_id: newId(), cli_id: ctx.cliId, bst_create_by: ctx.useId, bst_update_by: ctx.useId } });
      for (const { type, prefix } of INTERNAL_RESOLUTIONS) {
        await tx.tbl_invoice_resolutions.create({
          data: { irs_id: newId(), cli_id: ctx.cliId, irs_doc_type: type, irs_prefix: prefix, irs_from: 1, irs_to: INTERNAL_RANGE_TO, irs_create_by: ctx.useId, irs_update_by: ctx.useId },
        });
      }
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }
};

/** Configuración de la clínica (fila de la BD), creándola si falta. */
export const loadSettings = async (ctx, db = prisma) => {
  await ensureBillingSetup(ctx);
  return db.tbl_billing_settings.findFirst({ where: { cli_id: ctx.cliId } });
};

/** Credenciales descifradas del proveedor (objeto) o null. Nunca salen del servidor. */
export const providerCredentials = (settings) => (settings?.bst_credentials_enc ? JSON.parse(decryptSecret(settings.bst_credentials_enc)) : null);

// ---------------------------------------------------------------------------------------------
// 2. Numeración (decisión 10).
// ---------------------------------------------------------------------------------------------

/** Resolución activa de un tipo (sin bloquear), o null. */
export const activeResolution = (db, type, ctx) => db.tbl_invoice_resolutions.findFirst({ where: { cli_id: ctx.cliId, irs_doc_type: type, irs_active: true } });

/** Mayor número usado de una resolución: ventas (recibos y facturas) o notas crédito. */
const maxUsedNumber = async (db, resolution, ctx) => {
  const isNote = resolution.irs_doc_type === RESOLUTION_TYPES.CREDIT_NOTE || resolution.irs_doc_type === RESOLUTION_TYPES.INTERNAL_CREDIT_NOTE;
  const result = isNote
    ? await db.tbl_credit_notes.aggregate({ where: { cli_id: ctx.cliId, irs_id: resolution.irs_id }, _max: { cnt_doc_number: true } })
    : await db.tbl_sales.aggregate({ where: { cli_id: ctx.cliId, irs_id: resolution.irs_id }, _max: { sal_doc_number: true } });
  return isNote ? result._max.cnt_doc_number : result._max.sal_doc_number;
};

/**
 * Siguiente número de la resolución, dentro de la transacción que emite el documento y con la
 * resolución ya bloqueada (RESOLUCION_FACTURACION): el número no se repite y, si la transacción falla,
 * no se gasta. Revalida que siga activa, vigente y con rango.
 */
export const nextDocumentNumber = async (tx, irsId, ctx) => {
  const resolution = await tx.tbl_invoice_resolutions.findFirst({ where: { irs_id: irsId, cli_id: ctx.cliId } });
  if (!resolution?.irs_active) throw httpError(409, "La numeración cambió mientras cobrabas. Intenta de nuevo.");
  const today = await clinicToday(ctx.cliId, tx);
  if (!isResolutionValidOn(resolution, today)) throw httpError(409, "La resolución de numeración no está vigente. Registra la nueva en Facturación.");
  const number = nextInRange(resolution, await maxUsedNumber(tx, resolution, ctx));
  if (number === null) throw httpError(409, "Se agotó el rango de numeración. Registra la nueva resolución en Facturación.");
  return { irsId: resolution.irs_id, prefix: resolution.irs_prefix, number };
};

/** Resolución que usará el próximo documento de un tipo; 409 si no hay (antes de bloquear). */
export const requireActiveResolution = async (type, ctx) => {
  await ensureBillingSetup(ctx);
  const resolution = await activeResolution(prisma, type, ctx);
  if (!resolution) {
    const what = type === RESOLUTION_TYPES.CREDIT_NOTE ? "notas crédito electrónicas" : "facturas electrónicas";
    throw httpError(409, `No hay una numeración activa para ${what}. Regístrala en Facturación.`);
  }
  return resolution;
};

// ---------------------------------------------------------------------------------------------
// 3. Consultas.
// ---------------------------------------------------------------------------------------------

const resolutionDto = async (resolution, today, ctx) => {
  const next = nextInRange(resolution, await maxUsedNumber(prisma, resolution, ctx));
  return {
    irsId: resolution.irs_id,
    docType: resolution.irs_doc_type,
    resolutionNumber: resolution.irs_resolution_number,
    prefix: resolution.irs_prefix,
    from: resolution.irs_from,
    to: resolution.irs_to,
    validFrom: toDateOnly(resolution.irs_valid_from),
    validTo: toDateOnly(resolution.irs_valid_to),
    hasTechnicalKey: Boolean(resolution.irs_technical_key),
    active: Boolean(resolution.irs_active),
    nextNumber: next,
    valid: isResolutionValidOn(resolution, today),
    warnings: resolution.irs_active ? resolutionWarnings(resolution, next, today) : [],
    createdAt: resolution.irs_create_at,
  };
};

/** Configuración para la pantalla: sin credenciales (solo si están cargadas y cuándo se probaron). */
export const getSettings = async (ctx) => {
  const settings = await loadSettings(ctx);
  const [municipality, resolutions, today] = await Promise.all([
    settings.mun_id ? prisma.tbl_municipalities.findUnique({ where: { mun_id: settings.mun_id }, select: { mun_name: true, mun_department: true } }) : null,
    prisma.tbl_invoice_resolutions.findMany({ where: { cli_id: ctx.cliId }, orderBy: [{ irs_active: "desc" }, { irs_create_at: "desc" }] }),
    clinicToday(ctx.cliId),
  ]);
  const updated = await prisma.tbl_billing_settings.findFirst({ where: { cli_id: ctx.cliId }, select: { updated_by_user: USER_NAME_SELECT } });
  return {
    mode: settings.bst_mode,
    legalName: settings.bst_legal_name,
    personType: settings.bst_person_type,
    vatResponsible: Boolean(settings.bst_vat_responsible),
    taxResponsibilities: responsibilitiesFromText(settings.bst_tax_responsibilities),
    munId: settings.mun_id,
    municipalityName: municipality ? `${municipality.mun_name} (${municipality.mun_department})` : null,
    address: settings.bst_address,
    email: settings.bst_email,
    provider: settings.bst_provider,
    hasCredentials: Boolean(settings.bst_credentials_enc),
    credentialsAt: settings.bst_credentials_at,
    testedAt: settings.bst_tested_at,
    testOk: settings.bst_test_ok === null ? null : Boolean(settings.bst_test_ok),
    missingForElectronic: missingFiscalData(settings),
    resolutions: await Promise.all(resolutions.map((resolution) => resolutionDto(resolution, today, ctx))),
    providers: providerOptions(),
    taxResponsibilityOptions: Object.entries(TAX_RESPONSIBILITIES).map(([value, label]) => ({ value, label: `${value} · ${label}` })),
    updatedAt: settings.bst_update_at,
    updatedByName: userFullName(updated?.updated_by_user),
  };
};

/** Lo que el cobro necesita saber (modo y si discrimina IVA). */
export const billingContext = async (ctx, db = prisma) => {
  const settings = await loadSettings(ctx, db);
  return { mode: settings.bst_mode, vatResponsible: Boolean(settings.bst_vat_responsible), provider: settings.bst_provider };
};

// ---------------------------------------------------------------------------------------------
// 4. Escrituras.
// ---------------------------------------------------------------------------------------------

/** Para pasar a factura electrónica: datos completos, numeraciones activas y vigentes, prueba de conexión correcta. */
const assertReadyForElectronic = async (tx, settings, ctx) => {
  const missing = missingFiscalData(settings);
  if (missing.length) throw httpError(409, `Para facturar electrónicamente falta ${missing.join(", ")}.`);
  const today = await clinicToday(ctx.cliId, tx);
  for (const type of ELECTRONIC_RESOLUTION_TYPES) {
    const resolution = await activeResolution(tx, type, ctx);
    if (!resolution || !isResolutionValidOn(resolution, today)) {
      const what = type === RESOLUTION_TYPES.INVOICE ? "facturas" : "notas crédito";
      throw httpError(409, `Para facturar electrónicamente registra una numeración vigente de ${what}.`);
    }
  }
  if (!settings.bst_test_ok) throw httpError(409, "Para facturar electrónicamente prueba antes la conexión con el proveedor.");
};

/** Guarda los datos fiscales y el modo. Volver del modo electrónico al interno no se permite desde la clínica. */
export const saveSettings = async ({ input, ctx }) => {
  await ensureBillingSetup(ctx);
  return withTransaction(async (tx) => {
    const before = await tx.tbl_billing_settings.findFirst({ where: { cli_id: ctx.cliId } });
    if (input.munId && input.munId !== before.mun_id) {
      const municipality = await tx.tbl_municipalities.findFirst({ where: { mun_id: input.munId, sta_id: ACTIVE_STATUS }, select: { mun_id: true } });
      if (!municipality) throw httpError(400, "El municipio no existe o está inactivo.");
    }
    if (input.provider && !providerFor(input.provider)) throw httpError(400, "El proveedor no está disponible.");
    const data = {
      bst_legal_name: input.legalName || null,
      bst_person_type: input.personType || null,
      bst_vat_responsible: Boolean(input.vatResponsible),
      bst_tax_responsibilities: responsibilitiesToText(input.taxResponsibilities),
      mun_id: input.munId || null,
      bst_address: input.address || null,
      bst_email: input.email || null,
      bst_provider: input.provider || null,
      bst_mode: input.mode || before.bst_mode,
    };
    // Cambiar de proveedor invalida la prueba de conexión.
    if (data.bst_provider !== before.bst_provider) Object.assign(data, { bst_test_ok: null, bst_tested_at: null });
    if (before.bst_mode === DOC_MODES.ELECTRONIC && data.bst_mode === DOC_MODES.INTERNAL) {
      throw httpError(409, "Volver al recibo interno solo lo hace el administrador de la plataforma.");
    }
    if (data.bst_mode === DOC_MODES.ELECTRONIC) await assertReadyForElectronic(tx, { ...before, ...data }, ctx);
    const comparable = { ...before, bst_vat_responsible: Boolean(before.bst_vat_responsible) };
    const changes = diffFields(comparable, data, AUDITED_FIELDS);
    if (changes.length === 0) return { message: "No había cambios." };
    await tx.tbl_billing_settings.update({ where: { bst_id: before.bst_id }, data: { ...data, bst_update_by: ctx.useId } });
    await audit(tx, AUDIT_ENTITIES.BILLING_SETTINGS, before.bst_id, AUDIT_OPERATIONS.UPDATE, ctx, changes);
    return { message: data.bst_mode === DOC_MODES.ELECTRONIC && before.bst_mode !== DOC_MODES.ELECTRONIC ? "Facturación electrónica activada." : "Configuración guardada." };
  });
};

/** Guarda (cifradas) las credenciales del proveedor; vacías las borra. La bitácora no lleva valores. */
export const saveCredentials = async ({ credentials, ctx }) => {
  const settings = await loadSettings(ctx);
  const enc = credentials ? encryptSecret(JSON.stringify(credentials)) : null;
  return withTransaction(async (tx) => {
    await tx.tbl_billing_settings.update({
      where: { bst_id: settings.bst_id },
      data: { bst_credentials_enc: enc, bst_credentials_at: enc ? new Date() : null, bst_test_ok: null, bst_tested_at: null, bst_update_by: ctx.useId },
    });
    await audit(tx, AUDIT_ENTITIES.BILLING_SETTINGS, settings.bst_id, AUDIT_OPERATIONS.UPDATE, ctx, [
      { field: "credenciales", oldValue: settings.bst_credentials_enc ? "cargadas" : null, newValue: enc ? "actualizadas" : null },
    ]);
    return { message: enc ? "Credenciales guardadas." : "Credenciales borradas." };
  });
};

/** Prueba la conexión con el proveedor configurado y guarda el resultado. */
export const testConnection = async (ctx) => {
  const settings = await loadSettings(ctx);
  const adapter = providerFor(settings.bst_provider);
  if (!adapter) throw httpError(409, "Elige y guarda primero el proveedor.");
  let result;
  try {
    result = await adapter.testConnection(providerCredentials(settings));
  } catch (err) {
    result = { ok: false, message: `El proveedor no respondió: ${String(err.message ?? err).slice(0, 200)}` };
  }
  await withTransaction((tx) =>
    tx.tbl_billing_settings.update({ where: { bst_id: settings.bst_id }, data: { bst_test_ok: result.ok, bst_tested_at: new Date(), bst_update_by: ctx.useId } })
  );
  return { ok: result.ok, message: result.message };
};

const RESOLUTION_IDEMPOTENCY = Object.freeze({
  model: "tbl_invoice_resolutions",
  keyField: "irs_idempotency_key",
  hashField: "irs_idempotency_hash",
  ownerField: "irs_create_by",
  replay: (row) => ({ message: "Numeración registrada.", irsId: row.irs_id }),
});

/**
 * Registra una numeración de la DIAN (factura o nota crédito electrónica). Queda activa y reemplaza a la
 * anterior del mismo tipo, que se inactiva (no se borra: sus documentos la referencian). Un rango no
 * puede cruzarse con otro del mismo prefijo.
 */
export const saveResolution = async ({ input, ctx, idempotencyKey }) => {
  await ensureBillingSetup(ctx);
  const previous = await activeResolution(prisma, input.docType, ctx);
  return runIdempotent({
    target: RESOLUTION_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: input,
    execute: (idempotencyData) => {
      const work = async (tx) => {
        const current = await activeResolution(tx, input.docType, ctx);
        if ((current?.irs_id ?? null) !== (previous?.irs_id ?? null)) throw httpError(409, "La numeración cambió mientras la registrabas. Intenta de nuevo.");
        const others = await tx.tbl_invoice_resolutions.findMany({ where: { cli_id: ctx.cliId, irs_prefix: input.prefix }, select: { irs_prefix: true, irs_from: true, irs_to: true } });
        const clash = others.find((o) => rangesOverlap({ prefix: input.prefix, from: input.from, to: input.to }, { prefix: o.irs_prefix, from: o.irs_from, to: o.irs_to }));
        if (clash) throw httpError(409, `El rango se cruza con otra numeración del prefijo ${input.prefix} (${clash.irs_from} a ${clash.irs_to}).`);
        if (current) await tx.tbl_invoice_resolutions.update({ where: { irs_id: current.irs_id }, data: { irs_active: false, irs_update_by: ctx.useId } });
        const irsId = newId();
        await tx.tbl_invoice_resolutions.create({
          data: {
            irs_id: irsId,
            cli_id: ctx.cliId,
            irs_doc_type: input.docType,
            irs_resolution_number: input.resolutionNumber || null,
            irs_prefix: input.prefix,
            irs_from: input.from,
            irs_to: input.to,
            irs_valid_from: dateOnlyToDate(input.validFrom),
            irs_valid_to: dateOnlyToDate(input.validTo),
            irs_technical_key: input.technicalKey || null,
            irs_active: true,
            irs_create_by: ctx.useId,
            irs_update_by: ctx.useId,
            ...idempotencyData,
          },
        });
        await audit(tx, AUDIT_ENTITIES.INVOICE_RESOLUTION, irsId, AUDIT_OPERATIONS.CREATE, ctx, [
          { field: "tipo", oldValue: null, newValue: input.docType },
          { field: "prefijo", oldValue: null, newValue: input.prefix },
          { field: "rango", oldValue: null, newValue: `${input.from}-${input.to}` },
          { field: "resolucion", oldValue: null, newValue: input.resolutionNumber || null },
          { field: "reemplaza", oldValue: null, newValue: current?.irs_id ?? null },
        ]);
        return { message: "Numeración registrada.", irsId };
      };
      return previous ? withLockedTransaction({ RESOLUCION_FACTURACION: previous.irs_id }, work) : withTransaction(work);
    },
  });
};
