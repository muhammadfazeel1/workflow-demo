import WorkflowVersion from "../models/WorkflowVersion.js";
import Service from "../models/Service.js";

export async function createWorkflowVersion(serviceId, nodes, edges, startStepId) {
  const versionCount = await WorkflowVersion.countDocuments({ serviceId });
  const wv = await WorkflowVersion.create({
    serviceId,
    versionNumber: versionCount + 1,
    nodes: nodes || [],
    edges: edges || [],
    startStepId: startStepId || (nodes?.[0]?.id),
  });
  return wv;
}

export async function publishWorkflowVersion(wvId) {
  const wv = await WorkflowVersion.findByIdAndUpdate(
    wvId,
    { publishedAt: new Date() },
    { new: true }
  );
  if (!wv) throw new Error("Workflow version not found");
  await Service.findOneAndUpdate(
    { _id: wv.serviceId },
    { activeWorkflowVersionId: wvId }
  );
  return wv;
}
