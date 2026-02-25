import Request from "../models/Request.js";

export async function getRuntime(req, res) {
  try {
    const { requestId } = req.params;
    const doc = await Request.findById(requestId)
      .select("workflowRuntime currentSteps history")
      .lean();
    if (!doc) {
      return res.status(404).json({ error: "Request not found" });
    }
    res.json({
      workflowRuntime: doc.workflowRuntime || { activeTokens: [], completedNodes: [], mergeState: {} },
      currentSteps: doc.currentSteps || [],
      history: doc.history || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

