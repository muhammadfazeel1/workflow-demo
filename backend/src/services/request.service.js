import Request from "../models/Request.js";
import Service from "../models/Service.js";
import WorkflowVersion from "../models/WorkflowVersion.js";
import { WorkflowEngine } from "../engine/tokenWorkflowEngine.js";

export async function createRequest(serviceId, requestorId, serviceFormData) {
  const service = await Service.findById(serviceId);
  if (!service) throw new Error("Service not found");
  const wvId = service.activeWorkflowVersionId;
  if (!wvId) throw new Error("Service has no active workflow");

  const wv = await WorkflowVersion.findById(wvId);
  if (!wv) throw new Error("Workflow version not found");

  const req = await Request.create({
    serviceId,
    workflowVersionId: wvId,
    requestorId,
    serviceFormData: serviceFormData || {},
    status: "IN_PROGRESS",
    currentSteps: [],
    stepSubmissions: [],
    history: [{ type: "REQUEST_CREATED", at: new Date(), meta: {} }],
    workflowRuntime: { activeTokens: [], completedNodes: [], mergeState: {} },
  });

  // Initialize token-based runtime and auto-progress to first task(s).
  const engine = new WorkflowEngine(wv, req);
  engine.start();
  await req.save();

  return { request: req, executionId: null };
}

export async function performTaskAction(requestId, stepId, actorId, actionLabel, subFormData) {
  const req = await Request.findById(requestId);
  if (!req) throw new Error("Request not found");
  if (req.status !== "IN_PROGRESS") throw new Error("Request is not in progress");

  const step = (req.currentSteps || []).find((s) => s.stepId === stepId);
  if (!step) throw new Error("Step not found");
  if (step.status !== "ACTIVE") throw new Error("Step is not active");

  const actorStr = actorId.toString();
  const assigneeIds = (step.assigneeUserIds || []).map((id) => id.toString());
  if (!assigneeIds.includes(actorStr)) throw new Error("Actor not assigned to this step");

  const normalizedActionLabel = (actionLabel || "").trim();

  // Temporary debug logs for routing issues
  if (process.env.DEBUG_TASK_ACTION) {
    console.log("[performTaskAction] stepId:", stepId, "actionLabel:", actionLabel, "normalized:", normalizedActionLabel);
  }

  // Validate that the actionLabel matches an outgoing edge label for this step.
  if (!/reject/i.test(normalizedActionLabel)) {
    const wv = await WorkflowVersion.findById(req.workflowVersionId);
    if (!wv) throw new Error("Workflow version not found for request");
    const outgoing = (wv.edges || []).filter((e) => e.from === stepId);
    const chosen = outgoing.find((e) => (e.label || "").trim() === normalizedActionLabel);

    if (process.env.DEBUG_TASK_ACTION) {
      console.log(
        "[performTaskAction] outgoing edges for step",
        stepId,
        outgoing.map((e) => ({ id: e.id, label: e.label, to: e.to }))
      );
      console.log(
        "[performTaskAction] chosen edge",
        chosen ? { id: chosen.id, label: chosen.label, to: chosen.to } : null
      );
    }

    if (!chosen) {
      const msg = `No outgoing edge for actionLabel '${actionLabel}' from step '${stepId}'`;
      const err = new Error(msg);
      // Hint to controller to use HTTP 400 instead of 500.
      // eslint-disable-next-line no-extra-boolean-cast
      err.status = 400;
      throw err;
    }
  }

  const now = new Date();
  const isReject = /reject/i.test(normalizedActionLabel);

  // Mutate request document directly so workflow engine and DB stay in sync.
  req.stepSubmissions.push({
    stepId,
    actorId,
    actionLabel: normalizedActionLabel,
    subFormData: subFormData || {},
    at: now,
  });
  req.history.push({
    type: isReject ? "STEP_REJECTED" : "STEP_COMPLETED",
    at: now,
    meta: { stepId, actorId, actionLabel: normalizedActionLabel },
  });

  const stepEntry = (req.currentSteps || []).find((s) => s.stepId === stepId);
  if (stepEntry) {
    stepEntry.status = isReject ? "REJECTED" : "COMPLETED";
    stepEntry.completedAt = now;
  }

  const wv = await WorkflowVersion.findById(req.workflowVersionId);
  if (!wv) throw new Error("Workflow version not found for request");

  const engine = new WorkflowEngine(wv, req);

  if (isReject) {
    // Let engine mark request as rejected and clear tokens.
    engine.advanceTask(stepId, normalizedActionLabel);
    await req.save();
    return { request: req, rejected: true };
  }

  engine.advanceTask(stepId, normalizedActionLabel);
  await req.save();
  return { request: req, rejected: false };
}
