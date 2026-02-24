import mongoose from "mongoose";

const currentStepSchema = new mongoose.Schema({
  stepId: { type: String, required: true },
  assigneeUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  status: { type: String, enum: ["ACTIVE", "COMPLETED", "REJECTED"], required: true },
  startedAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
  branchGroupId: { type: String, default: null },
  branchPath: { type: [String], default: [] }, // e.g. ["GW_A:BG1", "GW_B:BG7"] for debugging
}, { _id: false });

const branchGroupSchema = new mongoose.Schema({
  branchGroupId: { type: String, required: true },
  gatewayNodeId: { type: String, required: true },
  mergeNodeId: { type: String, required: true },
  status: { type: String, enum: ["ACTIVE", "MERGED"], default: "ACTIVE" },
  createdAt: { type: Date, default: Date.now },
  mergedAt: { type: Date, default: null },
  expectedStepIds: [{ type: String }],
  completedStepIds: [{ type: String }],
}, { _id: false });

const stepSubmissionSchema = new mongoose.Schema({
  stepId: { type: String, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actionLabel: { type: String, required: true },
  subFormData: { type: mongoose.Schema.Types.Mixed, default: {} },
  at: { type: Date, default: Date.now },
}, { _id: false });

const historyEntrySchema = new mongoose.Schema({
  type: { type: String, required: true },
  at: { type: Date, default: Date.now },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { _id: false });

const requestSchema = new mongoose.Schema({
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
  workflowVersionId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowVersion", required: true },
  requestorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  serviceFormData: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ["IN_PROGRESS", "COMPLETED", "REJECTED"], default: "IN_PROGRESS" },
  engineExecutionId: { type: String, default: null },
  currentSteps: [currentStepSchema],
  stepSubmissions: [stepSubmissionSchema],
  history: [historyEntrySchema],
  branchGroups: [branchGroupSchema],
  // New token-based runtime state for workflow execution.
  workflowRuntime: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({ activeTokens: [], completedNodes: [], mergeState: {} }),
  },
}, { timestamps: true });

export default mongoose.model("Request", requestSchema);
