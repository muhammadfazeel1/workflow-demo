import Request from "../models/Request.js";

export async function getInbox(req, res) {
  try {
    const userId = req.params.userId;
    const requests = await Request.find({
      status: "IN_PROGRESS",
      "currentSteps.status": "ACTIVE",
      "currentSteps.assigneeUserIds": userId,
    })
      .populate("serviceId")
      .populate("requestorId")
      .sort({ createdAt: -1 })
      .lean();

    const tasks = [];
    for (const req of requests) {
      for (const step of req.currentSteps || []) {
        if (step.status !== "ACTIVE") continue;
        const assigneeIds = (step.assigneeUserIds || []).map((id) => id.toString());
        if (!assigneeIds.includes(userId)) continue;
        tasks.push({
          requestId: req._id.toString(),
          stepId: step.stepId,
          request: { ...req, _id: req._id.toString() },
          step,
        });
      }
    }

    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getTaskDetail(req, res) {
  try {
    const { requestId, stepId } = req.params;
    const request = await Request.findById(requestId)
      .populate("serviceId")
      .populate("workflowVersionId")
      .populate("currentSteps.assigneeUserIds")
      .lean();
    if (!request) return res.status(404).json({ error: "Request not found" });

    const step = (request.currentSteps || []).find((s) => s.stepId === stepId);
    if (!step || step.status !== "ACTIVE") return res.status(404).json({ error: "Task not found or not active" });

    const node = (request.workflowVersionId?.nodes || []).find((n) => n.id === stepId);
    const edges = (request.workflowVersionId?.edges || []).filter((e) => e.from === stepId);

    res.json({
      request,
      step,
      node,
      allowedActions: edges.map((e) => e.label),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function performTaskAction(req, res) {
  try {
    const { requestId, stepId } = req.params;
    const { actorId, actionLabel, subFormData } = req.body;
    if (!actorId || !actionLabel) {
      return res.status(400).json({ error: "actorId and actionLabel are required" });
    }
    const { performTaskAction: doAction } = await import("../services/request.service.js");
    const result = await doAction(requestId, stepId, actorId, actionLabel, subFormData);
    res.json(result);
  } catch (err) {
    const status = err?.status === 400 ? 400 : 500;
    res.status(status).json({ error: err.message });
  }
}
