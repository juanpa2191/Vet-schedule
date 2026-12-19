// Sin eliminar ni cambiar estado: la historia clínica no se borra (ADR-0009, decisión 5; DOM-03).
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { getClinicalRecordSchema, paginationClinicalRecordsSchema, voidClinicalRecordSchema } from "./clinicalRecords.validation.js";
import {
  getClinicalRecordController,
  getMyOpenClinicalRecordsController,
  getVetsSelectController,
  paginationClinicalRecordsController,
  voidClinicalRecordController,
} from "./clinicalRecords.controller.js";

const P = PERMISSIONS.clinical.clinicalRecords;
const routes = express.Router();

routes.post("/pagination_clinical_records", verifyToken, requirePermission(P.view), paginationClinicalRecordsSchema, validate, paginationClinicalRecordsController);
routes.get("/get_clinical_record", verifyToken, requirePermission(P.view), getClinicalRecordSchema, validate, getClinicalRecordController);
routes.get("/get_my_open_clinical_records", verifyToken, requirePermission(P.view), getMyOpenClinicalRecordsController);
routes.get("/get_vets_select", verifyToken, requirePermission(P.view), getVetsSelectController);
routes.put("/void_clinical_record", verifyToken, requirePermission(P.void), voidClinicalRecordSchema, validate, voidClinicalRecordController);

export default routes;
