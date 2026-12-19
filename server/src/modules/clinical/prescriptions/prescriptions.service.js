// Fórmula médica (ADR-0012): subtipo PRESCRIPTION de la historia clínica. Usa las funciones de la base
// (ADR-0009) dentro de su propia transacción (CROSS_MODULE_OPERATION, regla 2): crear con número
// consecutivo por clínica, editar mientras está abierta (los medicamentos se reemplazan juntos), cerrar
// (firma) y corregir con motivo. El PDF sale solo de una fórmula cerrada, al pedirlo, y no se guarda.
// Alcance de clínica en todo (cli_id de la sesión, ctx.cliId).
import { prisma } from "../../../common/configs/prismaClient.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { renderPrescriptionPdf } from "../../../common/services/pdf.service.js";
import { userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { createClinicalRecord, findLockedRecord, getClinicalRecord, transitionClinicalRecord } from "../clinicalRecords/clinicalRecords.service.js";
import {
  assertResponsibleVet,
  assertStateAllows,
  columnChanges,
  historyIdempotencyTarget,
  RECORD_STATES,
  RECORD_TYPES,
} from "../clinicalRecords/clinicalRecordsTerms.js";
import { closeProblem, ITEM_FIELDS, itemChanges, PRESCRIPTION_FIELDS, toItemRows } from "./prescriptionsTerms.js";

const NOT_FOUND = "No se encontró la fórmula.";

/** Columnas del subtipo desde lo que llega de la API (ya validado y saneado). */
const toColumns = (input) =>
  Object.fromEntries(
    PRESCRIPTION_FIELDS.map(({ field, column, type }) => {
      const value = input[field];
      if (value === undefined || value === null || value === "") return [column, null];
      return [column, type === "text" ? String(value).trim() || null : value];
    })
  );

const itemDto = (row) => Object.fromEntries([["order", row.pri_order], ...ITEM_FIELDS.map(({ field, column }) => [field, row[column] ?? null])]);

const prescriptionDto = (row, items) => ({
  number: row?.prs_number ?? null,
  ...Object.fromEntries(PRESCRIPTION_FIELDS.map(({ field, column }) => [field, row?.[column] ?? null])),
  items: [...items].sort((a, b) => a.pri_order - b.pri_order).map(itemDto),
});

/**
 * La consulta de origen es de la misma mascota y de la clínica, y no está anulada (ADR-0012). Solo se
 * valida si cambió, para no bloquear la edición de una fórmula cuya consulta se anuló después.
 */
const assertConsultation = async (tx, columns, { petId, before }, ctx) => {
  const consultationId = columns.clr_id_consultation;
  if (!consultationId || consultationId === before?.clr_id_consultation) return;
  const origin = await tx.tbl_clinical_records.findUnique({ where: { clr_id: consultationId }, select: { cli_id: true, pet_id: true, clr_type: true, clr_state: true } });
  if (!origin || origin.cli_id !== ctx.cliId || origin.clr_type !== RECORD_TYPES.CONSULTATION || origin.pet_id !== petId) {
    throw httpError(400, "La consulta de origen no es de esta mascota.");
  }
  if (origin.clr_state === RECORD_STATES.VOIDED) throw httpError(400, "La consulta de origen está anulada.");
};

const writeItems = async (tx, clrId, rows) => {
  await tx.tbl_prescription_items.deleteMany({ where: { clr_id: clrId } });
  if (rows.length) await tx.tbl_prescription_items.createMany({ data: rows.map((row) => ({ pri_id: newId(), clr_id: clrId, ...row })) });
};

/** Registro base ya bloqueado, de tipo fórmula, con su subtipo y sus medicamentos. */
const loadLockedPrescription = async (tx, clrId, ctx) => {
  const record = await findLockedRecord(tx, clrId, ctx);
  if (record.clr_type !== RECORD_TYPES.PRESCRIPTION) throw notFound(NOT_FOUND);
  const [prescription, items] = await Promise.all([
    tx.tbl_prescriptions.findUnique({ where: { clr_id: clrId } }),
    tx.tbl_prescription_items.findMany({ where: { clr_id: clrId } }),
  ]);
  return { record, prescription, items };
};

const changesOf = (before, columns, itemsBefore, itemRows) => [...columnChanges(PRESCRIPTION_FIELDS, before, columns), ...itemChanges(itemsBefore, itemRows)];

const audit = (tx, clrId, ctx, changes) =>
  changes.length ? writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes }) : null;

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_records",
  keyField: "clr_idempotency_key",
  hashField: "clr_idempotency_hash",
  ownerField: "clr_create_by",
  replay: (row) => ({ message: "Fórmula creada.", clrId: row.clr_id }),
});

const createPrescription = ({ petId, vetId, attendedAt, columns, itemRows, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, vetId, attendedAt, columns, itemRows },
    // El número es consecutivo por clínica: se asigna bajo el bloqueo de la CLINICA (antes que la
    // MASCOTA en LOCK_ORDER), así dos fórmulas simultáneas no toman el mismo número.
    execute: (idempotencyData) =>
      withLockedTransaction({ CLINICA: ctx.cliId, MASCOTA: petId }, async (tx) => {
        // "Ahora" se fija aquí y no en el contenido de la clave: el reintento sin fecha es la misma petición.
        const attendedNow = attendedAt || new Date().toISOString();
        const clrId = await createClinicalRecord(tx, { petId, type: RECORD_TYPES.PRESCRIPTION, attendedAt: attendedNow, vetId }, ctx, idempotencyData);
        await assertConsultation(tx, columns, { petId }, ctx);
        const last = await tx.tbl_prescriptions.aggregate({ where: { cli_id: ctx.cliId }, _max: { prs_number: true } });
        const number = (last._max.prs_number ?? 0) + 1;
        await tx.tbl_prescriptions.create({ data: { clr_id: clrId, clr_type: RECORD_TYPES.PRESCRIPTION, cli_id: ctx.cliId, prs_number: number, ...columns } });
        await writeItems(tx, clrId, itemRows);
        await audit(tx, clrId, ctx, [{ field: "prs_number", oldValue: null, newValue: String(number) }, ...changesOf(null, columns, [], itemRows)]);
        return { message: "Fórmula creada.", clrId, number };
      }),
  });

const updateOpenPrescription = ({ clrId, columns, itemRows, ctx }) =>
  withLockedTransaction(
    { REGISTRO_CLINICO: clrId },
    async (tx) => {
      const { record, prescription, items } = await loadLockedPrescription(tx, clrId, ctx);
      assertStateAllows("edit", record.clr_state);
      assertResponsibleVet(record, ctx, "editar", "la fórmula");
      await assertConsultation(tx, columns, { petId: record.pet_id, before: prescription }, ctx);
      const changes = changesOf(prescription, columns, items, itemRows);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_prescriptions.update({ where: { clr_id: clrId }, data: columns });
      await writeItems(tx, clrId, itemRows);
      await tx.tbl_clinical_records.update({ where: { clr_id: clrId }, data: { clr_update_by: ctx.useId } });
      await audit(tx, clrId, ctx, changes);
      return { message: "Fórmula guardada." };
    },
    { idempotent: true }
  );

/**
 * Crea (clrId ausente) o edita una fórmula abierta. Al crear, el responsable es `vetId` o quien crea,
 * y la fecha es `attendedAt` o ahora. Los medicamentos llegan completos y reemplazan a los guardados.
 */
export const savePrescription = async ({ clrId, petId, vetId, attendedAt, items, ctx, idempotencyKey, ...input }) => {
  const columns = toColumns(input);
  const itemRows = toItemRows(items);
  if (clrId) return updateOpenPrescription({ clrId, columns, itemRows, ctx });
  return createPrescription({ petId, vetId: vetId || ctx.useId, attendedAt: attendedAt || null, columns, itemRows, ctx, idempotencyKey });
};

const hasSignature = async (tx, useId) => Boolean(await tx.tbl_user_signatures.findUnique({ where: { use_id: useId }, select: { usg_id: true } }));

/** Cierra (firma) la fórmula: un medicamento como mínimo, y el responsable con tarjeta y firma (ADR-0012). */
export const closePrescription = ({ clrId, ctx, idempotencyKey }) =>
  runIdempotent({
    target: historyIdempotencyTarget("Fórmula cerrada."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close" },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, items } = await loadLockedPrescription(tx, clrId, ctx);
        // Solo con el responsable cerrando tiene sentido hablar de su firma; si es otro, la base lo dice.
        if (record.clr_state === RECORD_STATES.OPEN && record.use_id_vet === ctx.useId) {
          const problem = closeProblem({ itemCount: items.length, hasSignature: await hasSignature(tx, ctx.useId) });
          if (problem) throw httpError(400, problem);
        }
        await transitionClinicalRecord(tx, record, "close", ctx, { historyIdempotency });
        return { message: "Fórmula cerrada." };
      }),
  });

/** Corrige una fórmula cerrada (DOM-02): el responsable, con motivo, algo que cambie y al menos un medicamento. */
export const correctPrescription = ({ clrId, correctionReason, items, ctx, idempotencyKey, ...input }) => {
  const columns = toColumns(input);
  const itemRows = toItemRows(items);
  return runIdempotent({
    target: historyIdempotencyTarget("Fórmula corregida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "correct", correctionReason, columns, itemRows },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, prescription, items: before } = await loadLockedPrescription(tx, clrId, ctx);
        const changes = changesOf(prescription, columns, before, itemRows);
        if (record.clr_state === RECORD_STATES.CLOSED) {
          assertResponsibleVet(record, ctx, "corregir", "la fórmula");
          if (changes.length === 0) throw httpError(400, "No hay cambios para corregir.");
          if (itemRows.length === 0) throw httpError(400, "La fórmula debe conservar al menos un medicamento.");
          await assertConsultation(tx, columns, { petId: record.pet_id, before: prescription }, ctx);
        }
        // La transición verifica el estado (solo CLOSED) y el motivo; después se escribe el subtipo.
        await transitionClinicalRecord(tx, record, "correct", ctx, { reason: correctionReason, changes, historyIdempotency });
        await tx.tbl_prescriptions.update({ where: { clr_id: clrId }, data: columns });
        await writeItems(tx, clrId, itemRows);
        return { message: "Fórmula corregida." };
      }),
  });
};

/** Detalle: la base (estado, historial, cambios, acciones) más la fórmula y sus medicamentos. */
export const getPrescription = async (clrId, ctx) => {
  const base = await getClinicalRecord(clrId, ctx);
  if (base.type !== RECORD_TYPES.PRESCRIPTION) throw notFound(NOT_FOUND);
  const [prescription, items] = await Promise.all([
    prisma.tbl_prescriptions.findUnique({ where: { clr_id: clrId } }),
    prisma.tbl_prescription_items.findMany({ where: { clr_id: clrId } }),
  ]);
  return { ...base, prescription: prescriptionDto(prescription, items) };
};

/** Consultas de la mascota que pueden ser origen de una fórmula: las no anuladas, de la más reciente. */
export const getPrescriptionOrigins = async (petId, ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, clr_type: RECORD_TYPES.CONSULTATION, clr_state: { not: RECORD_STATES.VOIDED } },
    select: { clr_id: true, clr_attended_at: true, tbl_consultations: { select: { con_reason: true, con_final_diagnosis: true, con_presumptive_diagnosis: true } } },
    orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }],
    take: 50,
  });
  return rows.map((row) => ({
    clrId: row.clr_id,
    attendedAt: row.clr_attended_at,
    reason: row.tbl_consultations?.con_reason ?? null,
    diagnosis: row.tbl_consultations?.con_final_diagnosis || row.tbl_consultations?.con_presumptive_diagnosis || null,
  }));
};

const PDF_RECORD_SELECT = Object.freeze({
  cli_id: true,
  clr_type: true,
  clr_state: true,
  clr_attended_at: true,
  clr_closed_at: true,
  use_id_vet: true,
  vet_user: { select: { use_name: true, use_lastname: true, use_professional_card: true } },
  tbl_pets: {
    select: {
      pet_name: true,
      pet_record_number: true,
      pet_species_other: true,
      pet_breed_other: true,
      pet_sex: true,
      pet_birth_date: true,
      tbl_species: { select: { spe_name: true } },
      tbl_breeds: { select: { bre_name: true } },
      tbl_owners: { select: { own_name: true, own_document_type: true, own_document_number: true, own_mobile: true } },
    },
  },
  tbl_prescriptions: { include: { tbl_prescription_items: true } },
  tbl_clinical_record_history: { where: { crh_action: "CORRECT" }, select: { crh_create_at: true }, orderBy: { crh_create_at: "desc" }, take: 1 },
});

/**
 * PDF de una fórmula cerrada (ADR-0012, decisión 4): se genera al pedirlo, de lectura, fuera de toda
 * transacción. La firma del veterinario solo sale dentro del PDF.
 */
export const getPrescriptionPdf = async (clrId, ctx) => {
  const record = await prisma.tbl_clinical_records.findFirst({ where: { clr_id: clrId, cli_id: ctx.cliId }, select: PDF_RECORD_SELECT });
  if (!record || record.clr_type !== RECORD_TYPES.PRESCRIPTION) throw notFound(NOT_FOUND);
  if (record.clr_state !== RECORD_STATES.CLOSED) throw httpError(409, "Solo una fórmula cerrada se puede imprimir.");
  const [clinic, signature] = await Promise.all([
    prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_name: true, cli_tax_id: true, cli_address: true, cli_city: true, cli_phone: true, cli_email: true, cli_timezone: true } }),
    prisma.tbl_user_signatures.findUnique({ where: { use_id: record.use_id_vet }, select: { usg_image: true, usg_mime: true } }),
  ]);
  const pet = record.tbl_pets;
  const prescription = record.tbl_prescriptions;
  const buffer = await renderPrescriptionPdf({
    clinic: { name: clinic.cli_name, taxId: clinic.cli_tax_id, address: clinic.cli_address, city: clinic.cli_city, phone: clinic.cli_phone, email: clinic.cli_email },
    timezone: clinic.cli_timezone,
    number: prescription.prs_number,
    attendedAt: record.clr_attended_at,
    correctedAt: record.tbl_clinical_record_history[0]?.crh_create_at ?? null,
    owner: { name: pet.tbl_owners.own_name, document: `${pet.tbl_owners.own_document_type} ${pet.tbl_owners.own_document_number}`, mobile: pet.tbl_owners.own_mobile },
    pet: {
      name: pet.pet_name,
      recordNumber: pet.pet_record_number,
      species: pet.tbl_species?.spe_name ?? pet.pet_species_other ?? null,
      breed: pet.tbl_breeds?.bre_name ?? pet.pet_breed_other ?? null,
      sex: pet.pet_sex,
    },
    diagnosis: prescription.prs_diagnosis,
    notes: prescription.prs_notes,
    items: [...prescription.tbl_prescription_items].sort((a, b) => a.pri_order - b.pri_order).map(itemDto),
    vet: { name: userFullName(record.vet_user), professionalCard: record.vet_user?.use_professional_card ?? null },
    signature: signature ? { image: Buffer.from(signature.usg_image), mime: signature.usg_mime } : null,
  });
  return { buffer, fileName: `formula-${prescription.prs_number}.pdf` };
};
