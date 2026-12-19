import * as service from "./pets.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const PET_FIELDS = [
  "ownId",
  "name",
  "speId",
  "speciesOther",
  "breId",
  "breedOther",
  "sex",
  "reproductiveStatus",
  "birthDate",
  "approxYears",
  "approxMonths",
  "color",
  "microchip",
  "temperament",
  "diet",
];

export const paginationPetsController = handle(async (req, ctx) => ({ body: await service.paginationPets(req.body, ctx) }));

export const getPetController = handle(async (req, ctx) => ({ body: await service.getPet(req.query.petId, ctx) }));

export const savePetController = handle(async (req, ctx) => {
  const { petId } = req.body;
  const input = Object.fromEntries(PET_FIELDS.map((field) => [field, req.body[field]]));
  const body = await service.savePet({ petId: petId || null, ...input, ctx, idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null });
  return { status: petId ? 200 : 201, body };
});

export const setDeceasedPetController = handle(async (req, ctx) => ({
  body: await service.setDeceasedPet({ petId: req.body.petId, deceasedAt: req.body.deceasedAt || null, ctx }),
}));

export const changeStatusPetController = handle(async (req, ctx) => ({ body: await service.changeStatusPet({ petId: req.body.petId, staId: req.body.staId, ctx }) }));

export const deletePetController = handle(async (req, ctx) => ({ body: await service.deletePet({ petId: req.body.petId, ctx }) }));
