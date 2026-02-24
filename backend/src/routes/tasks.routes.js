import { Router } from "express";
import * as ctrl from "../controllers/inbox.controller.js";

const router = Router();
router.get("/:requestId/:stepId", ctrl.getTaskDetail);
router.post("/:requestId/:stepId/action", ctrl.performTaskAction);
export default router;