// Vacunación (ADR-0011): subtipo VACCINATION de la historia clínica. Usa las funciones de la base
// (ADR-0009) dentro de su propia transacción (CROSS_MODULE_OPERATION, regla 2): registrar (el auxiliar
// nombra al veterinario responsable), editar mientras está abierta, cerrar (firma) y corregir con
// motivo. La próxima dosis la sugiere el servidor y la decide el veterinario. Siempre con el
// alcance de clínica (cli_id de la sesión, ctx.cliId).
// Inventario (ADR-0016, decisión 8): si la vacuna del catálogo tiene productos ligados, el lote se elige
// del inventario; al cerrar se descuenta una unidad (bloqueo del PRODUCTO) y anular o corregir el lote
// la devuelve.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { renderVaccinationCardPdf } from "../../../common/services/pdf.service.js";
import { readPetPhotoForPdf } from "../attachments/attachments.service.js";
import { dateOnlyToDate, todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { createClinicalRecord, findLockedRecord, getClinicalRecord, transitionClinicalRecord } from "../clinicalRecords/clinicalRecords.service.js";
import {
  assertResponsibleVet,
  assertStateAllows,
  columnChanges,
  historyIdempotencyTarget,
  RECORD_STATES,
  RECORD_TYPES,
} from "../clinicalRecords/clinicalRecordsTerms.js";
import { dateProblem, suggestedNextDose, VACCINATION_FIELDS, vaccineFitsSpecies } from "./vaccinationsTerms.js";
import { findLotWithProduct, getVaccineLots, lotStocks, vaccineHasProducts } from "../../inventory/products/products.service.js";
import { registerVaccinationExit, reverseVaccinationExits } from "../../inventory/stockMovements/stockMovements.service.js";
import { PRODUCT_TYPES, UNIT_PLURALS } from "../../inventory/products/productsTerms.js";
import { toDecimal } from "../../inventory/stockMovements/stockMovementsTerms.js";

const NOT_FOUND = "No se encontró la vacunación.";

/** Columnas del subtipo desde lo que llega de la API (ya validado y saneado). */
export const vaccinationColumns = (input) =>
  Object.fromEntries(
    VACCINATION_FIELDS.map(({ field, column, type }) => {
      const value = input[field];
      if (value === undefined || value === null || value === "") return [column, null];
      if (type === "date") return [column, dateOnlyToDate(value)];
      if (type === "text") return [column, String(value).trim() || null];
      return [column, value];
    })
  );

const vaccinationDto = (row) => ({
  ...Object.fromEntries(
    VACCINATION_FIELDS.map(({ field, column, type }) => [field, type === "date" ? toDateOnly(row?.[column] ?? null) : (row?.[column] ?? null)])
  ),
  vaccineName: row?.tbl_vaccines?.vcn_name ?? row?.vac_vaccine_other ?? null,
});

/** Día de atención en la hora de la clínica ("AAAA-MM-DD"). */
const attendedDayOf = async (client, attendedAt, ctx) => {
  const clinic = await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } });
  return todayInTimezone(clinic?.cli_timezone ?? "UTC", new Date(attendedAt));
};

/**
 * Reglas del contenido contra la BD: vacuna del catálogo o escrita (una de las dos); la del catálogo,
 * de la clínica, activa y para la especie de la mascota (solo si cambió, para no bloquear la edición
 * de una vacuna que se inactivó después); lote no vencido y próxima dosis posterior a la atención.
 */
const assertContent = async (tx, columns, { petId, attendedAt, before }, ctx) => {
  if (Boolean(columns.vcn_id) === Boolean(columns.vac_vaccine_other)) {
    throw httpError(400, "Elige la vacuna del catálogo o escribe su nombre: una de las dos.");
  }
  await applyInventoryLot(tx, columns, before, ctx);
  if (columns.vcn_id && columns.vcn_id !== before?.vcn_id) {
    const vaccine = await tx.tbl_vaccines.findUnique({ where: { vcn_id: columns.vcn_id }, select: { cli_id: true, sta_id: true, spe_id: true } });
    if (!vaccine || vaccine.cli_id !== ctx.cliId || vaccine.sta_id !== ACTIVE_STATUS) throw httpError(400, "La vacuna no existe o está inactiva.");
    const pet = await tx.tbl_pets.findUnique({ where: { pet_id: petId }, select: { spe_id: true } });
    if (!vaccineFitsSpecies(vaccine, pet?.spe_id ?? null)) throw httpError(400, "La vacuna no es para la especie de la mascota.");
  }
  const problem = dateProblem({ lotExpiry: toDateOnly(columns.vac_lot_expiry), nextDoseDate: toDateOnly(columns.vac_next_dose_date) }, await attendedDayOf(tx, attendedAt, ctx));
  if (problem) throw httpError(400, problem);
};

/**
 * Lote del inventario (ADR-0016, decisión 8). Con lote: de un producto vacuna de la clínica ligado a la
 * vacuna elegida, con existencias, y la vacunación copia su número, vencimiento y laboratorio como
 * evidencia. Sin lote: solo si la vacuna no tiene productos ligados (se exige al registrar o al cambiar
 * de vacuna, para no bloquear una vacunación vieja).
 */
const applyInventoryLot = async (tx, columns, before, ctx) => {
  if (!columns.plt_id) {
    const changedVaccine = !before || columns.vcn_id !== before.vcn_id;
    if (columns.vcn_id && changedVaccine && (await vaccineHasProducts(tx, columns.vcn_id, ctx))) {
      throw httpError(400, "Esta vacuna tiene productos en el inventario: elige el lote.");
    }
    return;
  }
  if (!columns.vcn_id) throw httpError(400, "El lote del inventario va con una vacuna del catálogo.");
  const lot = await findLotWithProduct(tx, columns.plt_id, ctx);
  const product = lot?.tbl_products;
  if (!lot || lot.plt_is_default || product.prd_type !== PRODUCT_TYPES.VACCINE || product.vcn_id !== columns.vcn_id) {
    throw httpError(400, "El lote no es de un producto ligado a esta vacuna.");
  }
  if (columns.plt_id !== before?.plt_id) {
    if (product.sta_id !== ACTIVE_STATUS) throw httpError(400, "El producto de ese lote está inactivo.");
    const stock = (await lotStocks(tx, { cli_id: ctx.cliId, plt_id: lot.plt_id })).get(lot.plt_id) ?? toDecimal(0);
    if (!stock.greaterThan(0)) throw httpError(409, `El lote ${lot.plt_number} no tiene existencias.`);
  }
  columns.vac_lot = lot.plt_number;
  columns.vac_lot_expiry = lot.plt_expiry_date;
  columns.vac_laboratory = product.prd_brand ?? columns.vac_laboratory;
};

/** Producto del lote de una vacunación (para bloquearlo antes de la transacción), o null. */
const productOfLot = async (pltId, ctx) => (pltId ? ((await findLotWithProduct(prisma, pltId, ctx))?.prd_id ?? null) : null);

/** Registro base ya bloqueado, de tipo vacunación, con su subtipo. */
const loadLockedVaccination = async (tx, clrId, ctx) => {
  const record = await findLockedRecord(tx, clrId, ctx);
  if (record.clr_type !== RECORD_TYPES.VACCINATION) throw notFound(NOT_FOUND);
  const vaccination = await tx.tbl_vaccinations.findUnique({ where: { clr_id: clrId } });
  return { record, vaccination };
};

const audit = (tx, clrId, ctx, changes) =>
  changes.length ? writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes }) : null;

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_records",
  keyField: "clr_idempotency_key",
  hashField: "clr_idempotency_hash",
  ownerField: "clr_create_by",
  replay: (row) => ({ message: "Vacunación registrada.", clrId: row.clr_id }),
});

/**
 * Crea el registro base y la vacunación dentro de un `tx` que ya bloqueó la MASCOTA. Lo usan registrar
 * una vacunación y atender una cita (ADR-0013), dueña de su transacción. Devuelve el clrId.
 */
export const insertVaccination = async (tx, { petId, vetId, attendedAt, columns }, ctx, idempotencyData = {}) => {
  const clrId = await createClinicalRecord(tx, { petId, type: RECORD_TYPES.VACCINATION, attendedAt, vetId }, ctx, idempotencyData);
  await assertContent(tx, columns, { petId, attendedAt }, ctx);
  await tx.tbl_vaccinations.create({ data: { clr_id: clrId, clr_type: RECORD_TYPES.VACCINATION, ...columns } });
  await audit(tx, clrId, ctx, columnChanges(VACCINATION_FIELDS, null, columns));
  return clrId;
};

const createVaccination = ({ petId, vetId, attendedAt, columns, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, vetId, attendedAt, columns },
    // ADR-0009, decisión 6: crear bloquea la mascota para validar el fallecimiento bajo bloqueo.
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: petId }, async (tx) => {
        // "Ahora" se fija aquí y no en el contenido de la clave: el reintento sin fecha es la misma petición.
        const attendedNow = attendedAt || new Date().toISOString();
        const clrId = await insertVaccination(tx, { petId, vetId, attendedAt: attendedNow, columns }, ctx, idempotencyData);
        return { message: "Vacunación registrada.", clrId };
      }),
  });

const updateOpenVaccination = ({ clrId, columns, ctx }) =>
  withLockedTransaction(
    { REGISTRO_CLINICO: clrId },
    async (tx) => {
      const { record, vaccination } = await loadLockedVaccination(tx, clrId, ctx);
      assertStateAllows("edit", record.clr_state);
      assertResponsibleVet(record, ctx, "editar", "la vacunación");
      await assertContent(tx, columns, { petId: record.pet_id, attendedAt: record.clr_attended_at, before: vaccination }, ctx);
      const changes = columnChanges(VACCINATION_FIELDS, vaccination, columns);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_vaccinations.update({ where: { clr_id: clrId }, data: columns });
      await tx.tbl_clinical_records.update({ where: { clr_id: clrId }, data: { clr_update_by: ctx.useId } });
      await audit(tx, clrId, ctx, changes);
      return { message: "Vacunación guardada." };
    },
    { idempotent: true }
  );

/**
 * Registra (clrId ausente) o edita una vacunación abierta. Al registrar, el responsable es `vetId`
 * o quien registra (el auxiliar nombra al veterinario), y la aplicación es `attendedAt` o ahora.
 */
export const saveVaccination = async ({ clrId, petId, vetId, attendedAt, ctx, idempotencyKey, ...input }) => {
  const columns = vaccinationColumns(input);
  if (clrId) return updateOpenVaccination({ clrId, columns, ctx });
  return createVaccination({ petId, vetId: vetId || ctx.useId, attendedAt: attendedAt || null, columns, ctx, idempotencyKey });
};

/**
 * Cierra (firma) la vacunación: el veterinario responsable con tarjeta profesional (DOM-09). Con lote
 * del inventario, descuenta una unidad bajo el bloqueo del PRODUCTO (ADR-0016, decisión 8). El lote se
 * lee antes para saber qué producto bloquear; tomado el bloqueo se verifica que no haya cambiado.
 */
export const closeVaccination = async ({ clrId, ctx, idempotencyKey }) => {
  const current = await prisma.tbl_vaccinations.findUnique({ where: { clr_id: clrId }, select: { plt_id: true } });
  const pltId = current?.plt_id ?? null;
  const prdId = await productOfLot(pltId, ctx);
  return runIdempotent({
    target: historyIdempotencyTarget("Vacunación cerrada."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close" },
    execute: (historyIdempotency) =>
      withLockedTransaction(prdId ? { REGISTRO_CLINICO: clrId, PRODUCTO: prdId } : { REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, vaccination } = await loadLockedVaccination(tx, clrId, ctx);
        if ((vaccination.plt_id ?? null) !== pltId) throw httpError(409, "La vacunación cambió mientras la cerrabas. Vuelve a intentarlo.");
        if (!pltId && vaccination.vcn_id && (await vaccineHasProducts(tx, vaccination.vcn_id, ctx))) {
          throw httpError(400, "Esta vacuna tiene productos en el inventario: elige el lote antes de cerrar.");
        }
        await transitionClinicalRecord(tx, record, "close", ctx, { historyIdempotency });
        if (pltId) await registerVaccinationExit(tx, { prdId, pltId, clrId }, ctx);
        return { message: "Vacunación cerrada." };
      }),
  });
};

/** Corrige una vacunación cerrada (DOM-02): el responsable, con motivo, y algo tiene que cambiar. */
export const correctVaccination = async ({ clrId, correctionReason, ctx, idempotencyKey, ...input }) => {
  const columns = vaccinationColumns(input);
  const payload = { clrId, action: "correct", correctionReason, columns: { ...columns } };
  // Cambiar el lote descuenta del nuevo: se bloquea su producto (ADR-0016, decisión 8).
  const prdId = await productOfLot(columns.plt_id, ctx);
  return runIdempotent({
    target: historyIdempotencyTarget("Vacunación corregida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload,
    execute: (historyIdempotency) =>
      withLockedTransaction(prdId ? { REGISTRO_CLINICO: clrId, PRODUCTO: prdId } : { REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, vaccination } = await loadLockedVaccination(tx, clrId, ctx);
        if (record.clr_state === RECORD_STATES.CLOSED) {
          assertResponsibleVet(record, ctx, "corregir", "la vacunación");
          await assertContent(tx, columns, { petId: record.pet_id, attendedAt: record.clr_attended_at, before: vaccination }, ctx);
        }
        const changes = columnChanges(VACCINATION_FIELDS, vaccination, columns);
        if (record.clr_state === RECORD_STATES.CLOSED && changes.length === 0) throw httpError(400, "No hay cambios para corregir.");
        // La transición verifica el estado (solo CLOSED) y el motivo; después se escribe el subtipo.
        await transitionClinicalRecord(tx, record, "correct", ctx, { reason: correctionReason, changes, historyIdempotency });
        await tx.tbl_vaccinations.update({ where: { clr_id: clrId }, data: columns });
        if ((vaccination.plt_id ?? null) !== (columns.plt_id ?? null)) {
          await reverseVaccinationExits(tx, { clrId, reason: String(correctionReason).trim() }, ctx);
          if (columns.plt_id) await registerVaccinationExit(tx, { prdId, pltId: columns.plt_id, clrId }, ctx);
        }
        return { message: "Vacunación corregida." };
      }),
  });
};

/** Detalle: la base (estado, historial, cambios, acciones) más el contenido de la vacunación. */
export const getVaccination = async (clrId, ctx) => {
  const base = await getClinicalRecord(clrId, ctx);
  if (base.type !== RECORD_TYPES.VACCINATION) throw notFound(NOT_FOUND);
  const vaccination = await prisma.tbl_vaccinations.findUnique({ where: { clr_id: clrId }, include: { tbl_vaccines: { select: { vcn_name: true } } } });
  return { ...base, vaccination: vaccinationDto(vaccination) };
};

/**
 * Lotes del inventario para una vacuna del catálogo (ADR-0016, decisión 8): con existencias y sin vencer el
 * día de aplicación (por defecto, hoy), el que vence primero arriba. `required`: la vacuna tiene productos.
 */
export const getVaccinationLots = async ({ vaccineId, attendedAt }, ctx) => {
  const vaccine = await prisma.tbl_vaccines.findFirst({ where: { vcn_id: vaccineId, cli_id: ctx.cliId }, select: { vcn_id: true } });
  if (!vaccine) throw notFound("No se encontró la vacuna.");
  const day = await attendedDayOf(prisma, attendedAt || new Date().toISOString(), ctx);
  const [required, lots] = await Promise.all([vaccineHasProducts(prisma, vaccineId, ctx), getVaccineLots({ vcnId: vaccineId, day }, ctx)]);
  return { required, lots };
};

/** Próxima dosis sugerida para una vacuna del catálogo y un momento de aplicación (por defecto, ahora). */
export const previewNextDose = async ({ vaccineId, attendedAt }, ctx) => {
  const vaccine = await prisma.tbl_vaccines.findFirst({ where: { vcn_id: vaccineId, cli_id: ctx.cliId }, select: { vcn_booster_days: true } });
  if (!vaccine) throw notFound("No se encontró la vacuna.");
  const attendedDay = await attendedDayOf(prisma, attendedAt || new Date().toISOString(), ctx);
  return { boosterDays: vaccine.vcn_booster_days ?? null, nextDoseDate: suggestedNextDose(attendedDay, vaccine.vcn_booster_days) };
};

/**
 * Carnet de vacunas (ADR-0011, decisión 6): vacunaciones cerradas de la mascota, de la más reciente a
 * la más vieja, con la próxima dosis.
 */
export const getPetVaccinations = async (petId, ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, clr_type: RECORD_TYPES.VACCINATION, clr_state: RECORD_STATES.CLOSED },
    select: {
      clr_id: true,
      clr_attended_at: true,
      vet_user: USER_NAME_SELECT,
      tbl_vaccinations: { include: { tbl_vaccines: { select: { vcn_name: true } } } },
    },
    orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }],
    take: 200,
  });
  return rows.map((row) => {
    const vaccination = vaccinationDto(row.tbl_vaccinations);
    return {
      clrId: row.clr_id,
      attendedAt: row.clr_attended_at,
      vetName: userFullName(row.vet_user),
      vaccineName: vaccination.vaccineName,
      laboratory: vaccination.laboratory,
      lot: vaccination.lot,
      nextDoseDate: vaccination.nextDoseDate,
    };
  });
};

const PET_NOT_FOUND = "No se encontró la mascota.";

const CARD_PET_SELECT = Object.freeze({
  pet_name: true,
  att_id_photo: true,
  pet_record_number: true,
  pet_species_other: true,
  pet_breed_other: true,
  pet_sex: true,
  pet_color: true,
  pet_birth_date: true,
  pet_birth_date_estimated: true,
  pet_microchip: true,
  pet_deceased_at: true,
  tbl_species: { select: { spe_name: true } },
  tbl_breeds: { select: { bre_name: true } },
  tbl_owners: { select: { own_name: true, own_mobile: true } },
});

const CARD_RECORD_SELECT = Object.freeze({
  clr_id: true,
  clr_type: true,
  clr_attended_at: true,
  vet_user: { select: { use_name: true, use_lastname: true, use_professional_card: true } },
  tbl_vaccinations: { include: { tbl_vaccines: { select: { vcn_name: true } } } },
  tbl_dewormings: { include: { tbl_product_lots: { select: { tbl_products: { select: { prd_name: true, prd_unit: true } } } } } },
  tbl_clinical_record_history: { where: { crh_action: "CORRECT" }, select: { crh_create_at: true }, orderBy: { crh_create_at: "desc" }, take: 1 },
});

/** Nombre del archivo: "carnet-12-toby.pdf", sin tildes ni caracteres que rompan el encabezado. */
export const vaccinationCardFileName = (recordNumber, petName) => {
  const slug = String(petName ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]/)
    .filter(Boolean)
    .join("-")
    .slice(0, 40);
  const name = slug.endsWith("-") ? slug.slice(0, -1) : slug;
  return `carnet-${recordNumber}-${name || "mascota"}.pdf`;
};

/** Dosis de la desparasitación: la indicada o, si no hay, la cantidad del inventario con su unidad. */
const dewormingDose = (deworming) => {
  if (deworming.dwm_dose) return deworming.dwm_dose;
  if (deworming.dwm_quantity === null || deworming.dwm_quantity === undefined) return null;
  const unit = deworming.tbl_product_lots?.tbl_products?.prd_unit;
  return [toDecimal(deworming.dwm_quantity).toString(), UNIT_PLURALS[unit] ?? null].filter(Boolean).join(" ");
};

const cardRow = (record) => ({
  attendedAt: record.clr_attended_at,
  correctedAt: record.tbl_clinical_record_history[0]?.crh_create_at ?? null,
  vetName: userFullName(record.vet_user),
  professionalCard: record.vet_user?.use_professional_card ?? null,
});

/**
 * Carnet de vacunas y desparasitación en PDF (ADR-0011, decisión 6; propuesta del carnet): las vacunas y
 * las desparasitaciones CERRADAS de la mascota (sin abiertas, que no están firmadas, ni anuladas), de la
 * más reciente a la más antigua, con "corregida el …". De lectura, fuera de toda transacción; no se guarda.
 * Una mascota de otra clínica, o eliminada, responde 404.
 */
export const getVaccinationCardPdf = async (petId, ctx) => {
  const pet = await prisma.tbl_pets.findFirst({ where: { pet_id: petId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } }, select: CARD_PET_SELECT });
  if (!pet) throw notFound(PET_NOT_FOUND);
  const [clinic, user, records, photo] = await Promise.all([
    prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_name: true, cli_tax_id: true, cli_address: true, cli_city: true, cli_phone: true, cli_email: true, cli_timezone: true } }),
    prisma.tbl_users.findUnique({ where: { use_id: ctx.useId }, select: USER_NAME_SELECT.select }),
    prisma.tbl_clinical_records.findMany({
      where: {
        cli_id: ctx.cliId,
        pet_id: petId,
        clr_type: { in: [RECORD_TYPES.VACCINATION, RECORD_TYPES.DEWORMING] },
        clr_state: RECORD_STATES.CLOSED,
      },
      select: CARD_RECORD_SELECT,
      orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }],
    }),
    // Foto vigente de la mascota (ADR-0020, decisión 9): JPEG o PNG del disco; sin archivo, sin foto.
    readPetPhotoForPdf(pet.att_id_photo, ctx),
  ]);
  const vaccinations = records
    .filter((record) => record.clr_type === RECORD_TYPES.VACCINATION && record.tbl_vaccinations)
    .map((record) => {
      const vaccination = record.tbl_vaccinations;
      return {
        ...cardRow(record),
        vaccine: vaccination.tbl_vaccines?.vcn_name ?? vaccination.vac_vaccine_other ?? null,
        laboratory: vaccination.vac_laboratory,
        lot: vaccination.vac_lot,
        nextDoseDate: toDateOnly(vaccination.vac_next_dose_date),
      };
    });
  const dewormings = records
    .filter((record) => record.clr_type === RECORD_TYPES.DEWORMING && record.tbl_dewormings)
    .map((record) => {
      const deworming = record.tbl_dewormings;
      return {
        ...cardRow(record),
        type: deworming.dwm_type,
        product: deworming.tbl_product_lots?.tbl_products?.prd_name ?? deworming.dwm_product_other ?? null,
        dose: dewormingDose(deworming),
        nextDate: toDateOnly(deworming.dwm_next_date),
      };
    });
  const buffer = await renderVaccinationCardPdf({
    clinic: { name: clinic.cli_name, taxId: clinic.cli_tax_id, address: clinic.cli_address, city: clinic.cli_city, phone: clinic.cli_phone, email: clinic.cli_email },
    timezone: clinic.cli_timezone,
    generatedAt: new Date(),
    generatedBy: userFullName(user),
    pet: {
      name: pet.pet_name,
      recordNumber: pet.pet_record_number,
      species: pet.tbl_species?.spe_name ?? pet.pet_species_other ?? null,
      breed: pet.tbl_breeds?.bre_name ?? pet.pet_breed_other ?? null,
      sex: pet.pet_sex,
      color: pet.pet_color,
      birthDate: toDateOnly(pet.pet_birth_date),
      birthDateEstimated: pet.pet_birth_date_estimated,
      microchip: pet.pet_microchip,
      deceasedAt: toDateOnly(pet.pet_deceased_at),
    },
    // Solo nombre y teléfono del propietario: el carnet sale de la clínica (sin documento ni dirección).
    owner: { name: pet.tbl_owners.own_name, phone: pet.tbl_owners.own_mobile },
    photo,
    vaccinations,
    dewormings,
  });
  return { buffer, fileName: vaccinationCardFileName(pet.pet_record_number, pet.pet_name) };
};
