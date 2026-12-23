// Rutas del catálogo (DEC-020): las seis estándar de createMasterRouter.
import { createMasterRouter } from "../../../common/utils/masterRouter.utils.js";
import service from "./municipalities.service.js";

export default createMasterRouter(service);
