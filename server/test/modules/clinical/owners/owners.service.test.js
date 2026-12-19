import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/owners/owners.service.js");
const { currentConsent, isValidDocumentNumber, normalizeDocumentNumber } = await import("../../../../src/modules/clinical/owners/ownersTerms.js");

const CLINIC = testId(900);
const ctx = { useId: testId(1), cliId: CLINIC, ip: "::1", operationId: "op" };
const KEY = "11111111-1111-4111-8111-111111111111";
const INPUT = { documentType: "CC", documentNumber: "1020304050", name: "Ana Gómez", mobile: "+573001234567" };
const CONSENT = { method: "PAPER_SIGNED", acceptedAt: null, channels: { email: true, whatsapp: true } };
const owner = (extra = {}) => ({ own_id: testId(10), cli_id: CLINIC, sta_id: 1, own_name: "Ana Gómez", own_document_type: "CC", own_document_number: "1020304050", ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
});

describe("reglas de propietarios (ADR-0007)", () => {
  it("valida el número según el tipo de documento", () => {
    expect(normalizeDocumentNumber(" 1.020.304 ")).toBe("1020304");
    expect(isValidDocumentNumber("CC", "1020304")).toBe(true);
    expect(isValidDocumentNumber("CC", "ABC123")).toBe(false);
    expect(isValidDocumentNumber("NIT", "900123456-8")).toBe(true);
    expect(isValidDocumentNumber("NIT", "900123456-7")).toBe(false);
    expect(isValidDocumentNumber("PAS", "AB12345")).toBe(true);
  });

  it("el consentimiento vigente es el más reciente sin revocar", () => {
    expect(currentConsent([{ dco_id: "b", dco_revoked_at: new Date() }, { dco_id: "a", dco_revoked_at: null }])).toMatchObject({ dco_id: "a" });
    expect(currentConsent([])).toBeNull();
  });
});

describe("owners.service (ADR-0007, DOM-04)", () => {
  it("crea el propietario y su primer consentimiento en la misma transacción, con la clínica de la sesión", async () => {
    prismaMock.tbl_owners.findFirst.mockResolvedValue(null);
    const result = await service.saveOwner({ ...INPUT, consent: CONSENT, ctx, idempotencyKey: KEY });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    const ownerData = prismaMock.tbl_owners.create.mock.calls[0][0].data;
    const consentData = prismaMock.tbl_data_consents.create.mock.calls[0][0].data;
    expect(ownerData).toMatchObject({ cli_id: CLINIC, own_document_number: "1020304050", own_idempotency_key: KEY, sta_id: 1 });
    expect(consentData).toMatchObject({ own_id: ownerData.own_id, dco_method: "PAPER_SIGNED", dco_channel_email: true, dco_channel_sms: false, dco_channel_whatsapp: true });
    expect(consentData.dco_accepted_at).toBeInstanceOf(Date);
    expect(result).toEqual({ message: "Propietario creado.", ownId: ownerData.own_id });
    const entities = prismaMock.tbl_audit_log.createMany.mock.calls.map((call) => call[0].data[0].aud_entity);
    expect(entities).toEqual(["PROPIETARIO", "CONSENTIMIENTO"]);
  });

  it("sin consentimiento no crea", async () => {
    await expect(service.saveOwner({ ...INPUT, consent: null, ctx })).rejects.toMatchObject({ statusCode: 400 });
    expect(prismaMock.tbl_owners.create).not.toHaveBeenCalled();
  });

  it("un documento repetido responde 409 con el propietario existente (DEC-036)", async () => {
    prismaMock.tbl_owners.findFirst.mockResolvedValue({ own_id: testId(11), own_name: "Ana Gómez" });
    await expect(service.saveOwner({ ...INPUT, consent: CONSENT, ctx })).rejects.toMatchObject({ statusCode: 409, data: { ownId: testId(11), name: "Ana Gómez" } });
    expect(prismaMock.tbl_owners.findFirst.mock.calls[0][0].where).toMatchObject({ cli_id: CLINIC, own_document_type: "CC" });
  });

  it("una fecha de aceptación futura responde 400", async () => {
    prismaMock.tbl_owners.findFirst.mockResolvedValue(null);
    await expect(service.saveOwner({ ...INPUT, consent: { ...CONSENT, acceptedAt: "2999-01-01" }, ctx })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("un propietario de otra clínica responde 404 al editar, registrar consentimiento, revocar o eliminar", async () => {
    prismaMock.tbl_owners.findUnique.mockResolvedValue(owner({ cli_id: testId(901) }));
    await expect(service.saveOwner({ ownId: testId(10), ...INPUT, ctx })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.saveConsent({ ownId: testId(10), consent: CONSENT, ctx })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.revokeConsent({ ownId: testId(10), reason: "Lo pidió", ctx })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.deleteOwner({ ownId: testId(10), ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("editar bloquea el propietario y no toca los consentimientos", async () => {
    prismaMock.tbl_owners.findUnique.mockResolvedValue(owner());
    prismaMock.tbl_owners.findFirst.mockResolvedValue(null);
    await expect(service.saveOwner({ ownId: testId(10), ...INPUT, name: "Ana María Gómez", ctx })).resolves.toEqual({ message: "Propietario actualizado." });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_owners/);
    expect(prismaMock.tbl_data_consents.create).not.toHaveBeenCalled();
  });

  it("registrar un consentimiento agrega una fila; revocar marca todo lo vigente con motivo y autor", async () => {
    prismaMock.tbl_owners.findUnique.mockResolvedValue(owner());
    await expect(service.saveConsent({ ownId: testId(10), consent: { method: "DIGITAL_FORM", channels: { sms: true } }, ctx })).resolves.toMatchObject({
      message: "Consentimiento registrado.",
    });
    prismaMock.tbl_data_consents.updateMany.mockResolvedValue({ count: 2 });
    await expect(service.revokeConsent({ ownId: testId(10), reason: "Lo pidió el titular", ctx })).resolves.toEqual({ message: "Consentimiento revocado." });
    const update = prismaMock.tbl_data_consents.updateMany.mock.calls[0][0];
    expect(update.where).toEqual({ own_id: testId(10), dco_revoked_at: null });
    expect(update.data).toMatchObject({ dco_revoked_reason: "Lo pidió el titular", dco_revoked_by: ctx.useId });
  });

  it("con mascotas no se elimina: 409 con cuántas", async () => {
    prismaMock.tbl_owners.findUnique.mockResolvedValue(owner());
    prismaMock.tbl_pets.count.mockResolvedValue(2);
    await expect(service.deleteOwner({ ownId: testId(10), ctx })).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining("2 mascotas") });
    expect(prismaMock.tbl_owners.update).not.toHaveBeenCalled();
  });

  it("el listado filtra por la clínica y devuelve el consentimiento vigente y el conteo de mascotas", async () => {
    prismaMock.tbl_owners.findMany.mockResolvedValue([
      {
        ...owner(),
        own_mobile: "+573001234567",
        own_email: null,
        own_update_at: null,
        updated_by_user: null,
        _count: { tbl_pets: 1 },
        tbl_data_consents: [{ dco_id: testId(20), dco_policy_version: "2026-12", dco_accepted_at: new Date("2026-12-01T00:00:00Z"), dco_method: "PAPER_SIGNED", dco_channel_email: 1, dco_channel_sms: 0, dco_channel_whatsapp: 0, dco_revoked_at: null }],
      },
    ]);
    prismaMock.tbl_owners.count.mockResolvedValue(1);
    prismaMock.tbl_owners.groupBy.mockResolvedValue([{ sta_id: 1, _count: { _all: 1 } }]);
    const result = await service.paginationOwners({ search: "ana" }, ctx);
    expect(JSON.stringify(prismaMock.tbl_owners.findMany.mock.calls[0][0].where)).toContain(CLINIC);
    expect(result.results[0]).toMatchObject({ petsCount: 1, consent: { acceptedAt: "2026-12-01", channels: { email: true, sms: false, whatsapp: false } } });
  });
});
