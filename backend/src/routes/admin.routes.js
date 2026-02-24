import { Router } from "express";
import * as ctrl from "../controllers/admin.controller.js";

const router = Router();
router.post("/services", ctrl.createService);
router.put("/services/:id", ctrl.updateService);
router.get("/services/:serviceId/workflows", ctrl.listWorkflowsForService);
router.get("/services/:id", ctrl.getService);
router.get("/users", ctrl.listUsers);
router.post("/workflows", ctrl.createWorkflow);
router.post("/workflows/:id/publish", ctrl.publishWorkflow);
export default router;
