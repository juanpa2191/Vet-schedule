// Horario de atención y disponibilidad (ADR-0019). Ver lo pueden quienes ven la agenda; el horario de la
// clínica lo edita el Administrador; el de un veterinario, el Administrador o el propio veterinario.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  createAbsenceSchema,
  createClosureSchema,
  deleteAbsenceSchema,
  deleteClosureSchema,
  getHolidaysSchema,
  getVetScheduleSchema,
  listClosuresSchema,
  listFreeSlotsSchema,
  saveClinicHoursSchema,
  saveVetHoursSchema,
} from "./schedules.validation.js";
import {
  createAbsenceController,
  createClosureController,
  deleteAbsenceController,
  deleteClosureController,
  getClinicHoursController,
  getHolidaysController,
  getVetScheduleController,
  listClosuresController,
  listFreeSlotsController,
  listOutOfScheduleController,
  saveClinicHoursController,
  saveVetHoursController,
} from "./schedules.controller.js";

const P = PERMISSIONS.clinical.schedules;
// Las horas libres las pide quien agenda (diálogo de la cita), aunque no vea la pantalla de horarios.
const AGENDA = PERMISSIONS.clinical.appointments;
const VET_EDIT = [P.editVet, P.editOwn];
const routes = express.Router();

routes.get("/get_clinic_hours", verifyToken, requirePermission([P.view, AGENDA.view]), getClinicHoursController);
routes.put("/save_clinic_hours", verifyToken, requirePermission(P.editClinic), saveClinicHoursSchema, validate, saveClinicHoursController);
routes.get("/list_closures", verifyToken, requirePermission([P.view, AGENDA.view]), listClosuresSchema, validate, listClosuresController);
routes.post("/create_closure", verifyToken, requirePermission(P.editClinic), createClosureSchema, validate, createClosureController);
routes.put("/delete_closure", verifyToken, requirePermission(P.editClinic), deleteClosureSchema, validate, deleteClosureController);
routes.get("/get_vet_schedule", verifyToken, requirePermission(P.view), getVetScheduleSchema, validate, getVetScheduleController);
routes.put("/save_vet_hours", verifyToken, requirePermission(VET_EDIT), saveVetHoursSchema, validate, saveVetHoursController);
routes.post("/create_absence", verifyToken, requirePermission(VET_EDIT), createAbsenceSchema, validate, createAbsenceController);
routes.put("/delete_absence", verifyToken, requirePermission(VET_EDIT), deleteAbsenceSchema, validate, deleteAbsenceController);
routes.get("/list_free_slots", verifyToken, requirePermission([AGENDA.create, AGENDA.edit]), listFreeSlotsSchema, validate, listFreeSlotsController);
routes.get("/list_out_of_schedule", verifyToken, requirePermission(P.view), listOutOfScheduleController);
routes.get("/get_holidays", verifyToken, requirePermission([P.view, AGENDA.view]), getHolidaysSchema, validate, getHolidaysController);

export default routes;
