// Clínicas de la plataforma (ADR-0015, decisión 4). Lo usa solo el perfil Administrador de plataforma
// desde la clínica Plataforma (requirePlatform en las rutas). Corre fuera del alcance de clínica: es la
// única área que lee y crea en todas. No lee datos clínicos ni de propietarios: solo la clínica, cuántos
// usuarios tiene y cuánto espacio ocupan sus adjuntos (sin leerlos).
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, INACTIVE_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import {
  ADMIN_PROFILE_DESCRIPTION,
  ADMIN_PROFILE_NAME,
  BASE_CLINIC_PROFILES,
  BASE_PROFILE_KEYS,
  BASE_VACCINES,
  PLATFORM_CLINIC_ID,
  clinicAdminPermissionIds,
} from "../../../common/constants/platform.constants.js";
import { runWithoutClinicScope } from "../../../common/services/clinicScope.service.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { containsFilter, countByStatus, filtersWhere, paginate, resolveOrderBy } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { insertDefaultClinicHours } from "../../clinical/schedules/schedules.service.js";
import { storageBytesByClinic } from "../../clinical/attachments/attachments.service.js";

const AUDITED_FIELDS = ["cli_name", "cli_tax_id", "cli_address", "cli_city", "cli_phone", "cli_email", "cli_timezone", "sta_id"];
const NOT_FOUND = "No se encontró la clínica.";
const BCRYPT_ROUNDS = 10;

export const CLINIC_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ cli_name: dir }, { cli_id: "asc" }],
  city: (dir) => [{ cli_city: dir }, { cli_name: "asc" }],
  createdAt: (dir) => [{ cli_create_at: dir }, { cli_id: "asc" }],
  status: (dir) => [{ sta_id: dir }, { cli_name: "asc" }],
});

const CLINIC_SELECT = Object.freeze({
  cli_id: true,
  cli_name: true,
  cli_tax_id: true,
  cli_address: true,
  cli_city: true,
  cli_phone: true,
  cli_email: true,
  cli_timezone: true,
  sta_id: true,
  cli_create_at: true,
  cli_update_at: true,
  updated_by_user: USER_NAME_SELECT,
  _count: { select: { tbl_users: { where: { sta_id: { not: DELETED_STATUS } } } } },
});

const toDto = (row, storageBytes = 0) => ({
  cliId: row.cli_id,
  name: row.cli_name,
  taxId: row.cli_tax_id,
  address: row.cli_address,
  city: row.cli_city,
  phone: row.cli_phone,
  email: row.cli_email,
  timezone: row.cli_timezone,
  staId: row.sta_id,
  statusName: STATUS_NAMES[row.sta_id],
  usersCount: row._count?.tbl_users ?? 0,
  // Espacio de sus adjuntos, activos y anulados (ADR-0020, decisión 11): para decidir si se cobra o limita.
  storageBytes,
  createdAt: row.cli_create_at,
  updatedAt: row.cli_update_at,
  updatedByName: userFullName(row.updated_by_user),
});

const toData = ({ name, taxId, address, city, phone, email, timezone }) => ({
  cli_name: name,
  cli_tax_id: taxId,
  cli_address: address,
  cli_city: city,
  cli_phone: phone,
  cli_email: email || null,
  cli_timezone: timezone,
});

// La clínica Plataforma no se lista, no se edita ni se suspende desde aquí.
const CLIENT_CLINICS = Object.freeze({ cli_id: { not: PLATFORM_CLINIC_ID }, sta_id: { not: DELETED_STATUS } });

const listWhere = ({ name, taxId, city }) =>
  filtersWhere(CLIENT_CLINICS, [containsFilter("cli_name", name), containsFilter("cli_tax_id", taxId), containsFilter("cli_city", city)]);

export const paginationClinics = ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }) =>
  runWithoutClinicScope(async () => {
    const where = listWhere(filters);
    const orderBy = resolveOrderBy(CLINIC_SORT_FIELDS, sortField, sortOrder, "name");
    const [result, statusCounts] = await Promise.all([
      paginate(prisma.tbl_clinics, { where: staId ? { AND: [where, { sta_id: staId }] } : where, select: CLINIC_SELECT, orderBy }, { first, rows, page, limit }),
      countByStatus(prisma.tbl_clinics, where),
    ]);
    const storage = await storageBytesByClinic(result.results.map((row) => row.cli_id));
    return { ...result, results: result.results.map((row) => toDto(row, storage.get(row.cli_id) ?? 0)), statusCounts };
  });

export const getClinic = (cliId) =>
  runWithoutClinicScope(async () => {
    const row = await prisma.tbl_clinics.findFirst({ where: { AND: [CLIENT_CLINICS, { cli_id: cliId }] }, select: CLINIC_SELECT });
    if (!row) throw notFound(NOT_FOUND);
    const storage = await storageBytesByClinic([row.cli_id]);
    return toDto(row, storage.get(row.cli_id) ?? 0);
  });

/** Contraseña temporal del primer administrador: se muestra una sola vez y se cambia en el primer ingreso. */
export const generateTemporaryPassword = () => `${crypto.randomBytes(9).toString("base64url")}7a`;

const idempotencyTarget = {
  model: "tbl_clinics",
  keyField: "cli_idempotency_key",
  hashField: "cli_idempotency_hash",
  ownerField: "cli_create_by",
  // La contraseña temporal no se guarda: el reintento no puede repetirla.
  replay: (row) => ({ message: "Clínica creada. La contraseña temporal ya se entregó en la primera respuesta.", cliId: row.cli_id }),
};

const createProfile = async (tx, { cliId, baseKey, name, description, perIds, ctx }) => {
  const proId = newId();
  await tx.tbl_profiles.create({
    data: {
      pro_id: proId,
      cli_id: cliId,
      pro_base_key: baseKey,
      pro_name: name,
      pro_description: description,
      sta_id: ACTIVE_STATUS,
      pro_create_by: ctx.useId,
      pro_update_by: ctx.useId,
    },
  });
  await tx.tbl_profile_permissions.createMany({ data: perIds.map((perId) => ({ pro_id: proId, per_id: perId })) });
  return proId;
};

/**
 * Alta de una clínica en una transacción (ADR-0015, decisión 4): la clínica, sus perfiles base con sus
 * permisos, sus vacunas base, su horario inicial y su primer usuario Administrador con contraseña temporal.
 */
export const createClinic = ({ adminName, adminLastname, adminEmail, ctx, idempotencyKey, ...fields }) =>
  runWithoutClinicScope(async () => {
    const data = toData(fields);
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);
    return runIdempotent({
      target: idempotencyTarget,
      key: idempotencyKey,
      ownerId: ctx.useId,
      payload: { ...data, adminName, adminLastname, adminEmail },
      execute: (idempotencyData) =>
        withTransaction(async (tx) => {
          const taken = await tx.tbl_users.findFirst({ where: { use_email: adminEmail, sta_id: { not: DELETED_STATUS } }, select: { use_id: true } });
          if (taken) throw httpError(409, "Ya existe un usuario con ese correo.");

          const cliId = newId();
          await tx.tbl_clinics.create({
            data: { cli_id: cliId, ...data, ...idempotencyData, sta_id: ACTIVE_STATUS, cli_create_by: ctx.useId, cli_update_by: ctx.useId },
          });
          const adminProId = await createProfile(tx, {
            cliId,
            baseKey: BASE_PROFILE_KEYS.ADMIN,
            name: ADMIN_PROFILE_NAME,
            description: ADMIN_PROFILE_DESCRIPTION,
            perIds: clinicAdminPermissionIds(),
            ctx,
          });
          for (const base of BASE_CLINIC_PROFILES) {
            await createProfile(tx, { cliId, baseKey: base.pro_base_key, name: base.pro_name, description: base.pro_description, perIds: base.perIds, ctx });
          }
          await tx.tbl_vaccines.createMany({
            data: BASE_VACCINES.map((vaccine) => ({
              vcn_id: newId(),
              cli_id: cliId,
              ...vaccine,
              sta_id: ACTIVE_STATUS,
              vcn_create_by: ctx.useId,
              vcn_update_by: ctx.useId,
            })),
          });
          // Toda clínica tiene horario laboral desde el alta (ADR-0019, decisión 7); el Administrador lo ajusta.
          await insertDefaultClinicHours(tx, cliId, ctx.useId);
          const useId = newId();
          await tx.tbl_users.create({
            data: {
              use_id: useId,
              use_name: adminName,
              use_lastname: adminLastname,
              use_email: adminEmail,
              use_password: passwordHash,
              use_must_change_password: true,
              pro_id: adminProId,
              cli_id: cliId,
              sta_id: ACTIVE_STATUS,
              use_create_by: ctx.useId,
              use_update_by: ctx.useId,
            },
          });

          await writeAudit(tx, {
            entity: AUDIT_ENTITIES.CLINIC,
            recordId: cliId,
            operation: AUDIT_OPERATIONS.CREATE,
            ctx,
            changes: diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, AUDITED_FIELDS),
          });
          await writeAudit(tx, {
            entity: AUDIT_ENTITIES.USER,
            recordId: useId,
            operation: AUDIT_OPERATIONS.CREATE,
            ctx,
            changes: [
              { field: "use_email", oldValue: null, newValue: adminEmail },
              { field: "cli_id", oldValue: null, newValue: cliId },
            ],
          });
          return { message: "Clínica creada.", cliId, adminEmail, temporaryPassword };
        }),
    });
  });

const findLockedClinic = async (tx, cliId) => {
  if (cliId === PLATFORM_CLINIC_ID) throw notFound(NOT_FOUND);
  const before = await tx.tbl_clinics.findUnique({ where: { cli_id: cliId } });
  if (!before || before.sta_id === DELETED_STATUS) throw notFound(NOT_FOUND);
  return before;
};

export const updateClinic = ({ cliId, ctx, ...fields }) =>
  runWithoutClinicScope(() =>
    withLockedTransaction(
      { CLINICA: cliId },
      async (tx) => {
        const before = await findLockedClinic(tx, cliId);
        const data = toData(fields);
        const changes = diffFields(before, data, AUDITED_FIELDS);
        if (changes.length === 0) return { message: "No había cambios." };
        await tx.tbl_clinics.update({ where: { cli_id: cliId }, data: { ...data, cli_update_by: ctx.useId } });
        await writeAudit(tx, { entity: AUDIT_ENTITIES.CLINIC, recordId: cliId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
        return { message: "Clínica actualizada." };
      },
      { idempotent: true }
    )
  );

/**
 * Suspender (INACTIVE) o reactivar (ACTIVE). Suspender cierra las sesiones de sus usuarios y desde ese
 * momento no pueden entrar; los datos se conservan (ADR-0015, decisión 4).
 */
export const changeStatusClinic = ({ cliId, staId, ctx }) =>
  runWithoutClinicScope(() =>
    withLockedTransaction(
      { CLINICA: cliId },
      async (tx) => {
        const before = await findLockedClinic(tx, cliId);
        if (before.sta_id === staId) return { message: "La clínica ya tenía ese estado." };
        await tx.tbl_clinics.update({ where: { cli_id: cliId }, data: { sta_id: staId, cli_update_by: ctx.useId } });
        let closedSessions = 0;
        if (staId === INACTIVE_STATUS) {
          ({ count: closedSessions } = await tx.tbl_sessions.deleteMany({ where: { tbl_users: { is: { cli_id: cliId } } } }));
        }
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CLINIC,
          recordId: cliId,
          operation: AUDIT_OPERATIONS.CHANGE_STATUS,
          ctx,
          changes: [
            ...diffFields(before, { sta_id: staId }, AUDITED_FIELDS),
            ...(closedSessions ? [{ field: "sesiones_cerradas", oldValue: null, newValue: String(closedSessions) }] : []),
          ],
        });
        return { message: staId === ACTIVE_STATUS ? "Clínica reactivada." : "Clínica suspendida. Sus usuarios ya no pueden entrar." };
      },
      { idempotent: true }
    )
  );
