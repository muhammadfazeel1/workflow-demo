import { Router } from "express";
import * as ctrl from "../controllers/client.controller.js";

const router = Router();
router.get("/services", ctrl.listServices);
router.get("/services/:id/form", ctrl.getServiceForm);
router.post("/requests", ctrl.createClientRequest);
router.get("/requests/:id", ctrl.getRequest);
router.get("/requests", ctrl.listRequests);
export default router;
