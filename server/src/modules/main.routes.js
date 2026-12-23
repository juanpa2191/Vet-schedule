// Monta cada módulo bajo /api/<área>/<módulo> (API_STANDARD). Un módulo nuevo se registra aquí.
import express from "express";
import authRoutes from "./auth/auth.routes.js";
import healthRoutes from "./app/health/health.routes.js";
import generalRoutes from "./app/general/general.routes.js";
import usersRoutes from "./security/users/users.routes.js";
import profilesRoutes from "./security/profiles/profiles.routes.js";
import permissionsRoutes from "./security/permissions/permissions.routes.js";
import clinicSettingsRoutes from "./admin/clinicSettings/clinicSettings.routes.js";
import speciesRoutes from "./admin/species/species.routes.js";
import breedsRoutes from "./admin/breeds/breeds.routes.js";
import vaccinesRoutes from "./admin/vaccines/vaccines.routes.js";
import ownersRoutes from "./clinical/owners/owners.routes.js";
import petsRoutes from "./clinical/pets/pets.routes.js";
import clinicalRecordsRoutes from "./clinical/clinicalRecords/clinicalRecords.routes.js";
import consultationsRoutes from "./clinical/consultations/consultations.routes.js";
import vaccinationsRoutes from "./clinical/vaccinations/vaccinations.routes.js";
import prescriptionsRoutes from "./clinical/prescriptions/prescriptions.routes.js";
import appointmentsRoutes from "./clinical/appointments/appointments.routes.js";
import productsRoutes from "./inventory/products/products.routes.js";
import stockMovementsRoutes from "./inventory/stockMovements/stockMovements.routes.js";
import clinicsRoutes from "./platform/clinics/clinics.routes.js";

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/app/health", healthRoutes);
router.use("/app", generalRoutes);
router.use("/security/users", usersRoutes);
router.use("/security/profiles", profilesRoutes);
router.use("/security/permissions", permissionsRoutes);
router.use("/admin/clinicSettings", clinicSettingsRoutes);
router.use("/admin/species", speciesRoutes);
router.use("/admin/breeds", breedsRoutes);
router.use("/admin/vaccines", vaccinesRoutes);
router.use("/clinical/owners", ownersRoutes);
router.use("/clinical/pets", petsRoutes);
router.use("/clinical/clinicalRecords", clinicalRecordsRoutes);
router.use("/clinical/consultations", consultationsRoutes);
router.use("/clinical/vaccinations", vaccinationsRoutes);
router.use("/clinical/prescriptions", prescriptionsRoutes);
router.use("/clinical/appointments", appointmentsRoutes);
router.use("/inventory/products", productsRoutes);
router.use("/inventory/stockMovements", stockMovementsRoutes);
router.use("/platform/clinics", clinicsRoutes);

export default router;
