import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { sanitizeInput } from "../../../common/middlewares/sanitize.middleware.js";
import { attachmentUpload } from "../attachments/attachments.routes.js";
import { getPetPhotoSchema, savePetPhotoSchema } from "../attachments/attachments.validation.js";
import { getPetPhotoController, savePetPhotoController } from "../attachments/attachments.controller.js";
import { changeStatusPetSchema, deletePetSchema, getPetSchema, paginationPetsSchema, savePetSchema, setDeceasedPetSchema } from "./pets.validation.js";
import {
  changeStatusPetController,
  deletePetController,
  getPetController,
  paginationPetsController,
  savePetController,
  setDeceasedPetController,
} from "./pets.controller.js";

const P = PERMISSIONS.clinical.pets;
const routes = express.Router();

routes.post("/pagination_pets", verifyToken, requirePermission(P.view), paginationPetsSchema, validate, paginationPetsController);
routes.get("/get_pet", verifyToken, requirePermission(P.view), getPetSchema, validate, getPetController);
routes.post(
  "/save_pet",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.petId) ? P.create : P.edit)),
  savePetSchema,
  validate,
  savePetController
);
routes.put("/set_deceased_pet", verifyToken, requirePermission(P.deceased), setDeceasedPetSchema, validate, setDeceasedPetController);
routes.put("/change_status_pet", verifyToken, requirePermission(P.changeStatus), changeStatusPetSchema, validate, changeStatusPetController);
// Foto de la mascota (ADR-0020, decisión 9): un adjunto PET_PHOTO; cambiarla anula la anterior.
routes.put("/save_pet_photo", verifyToken, requirePermission(P.edit), attachmentUpload, sanitizeInput, savePetPhotoSchema, validate, savePetPhotoController);
routes.get("/get_pet_photo", verifyToken, requirePermission(P.view), getPetPhotoSchema, validate, getPetPhotoController);
routes.put("/delete_pet", verifyToken, requirePermission(P.delete), deletePetSchema, validate, deletePetController);

export default routes;
