import { Router } from "express";
import Request from "../models/Request.js";
import { getRuntime } from "../controllers/debug.controller.js";

const router = Router();

/**
 * GET /debug/request/:id
 * Read-only: returns request document including branchGroups and history.
 */
router.get("/request/:id", async (req, res) => {
  try {
    const request = await Request.findById(req.params.id).lean();
    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }
    res.json(request);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /debug/runtime/:requestId
 * Returns workflowRuntime, currentSteps, and history for observability.
 */
router.get("/runtime/:requestId", getRuntime);

export default router;
