import { Router } from "express";
import * as ctrl from "../controllers/inbox.controller.js";

const router = Router();
router.get("/:userId", ctrl.getInbox);
export default router;
