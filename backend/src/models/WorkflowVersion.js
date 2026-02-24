import mongoose from "mongoose";

const nodeSchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, required: true },
  type: { type: String, enum: ["task", "gateway", "merge", "end"], required: true },
  gatewayType: { type: String, enum: ["exclusive", "inclusive"], default: null },
  mergeNodeId: { type: String, default: null },
  assigneeUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  subFormSchema: { type: mongoose.Schema.Types.Mixed, default: null },
  position: { type: mongoose.Schema.Types.Mixed, default: null }, // { x, y } for visual builder layout
}, { _id: false });

const edgeSchema = new mongoose.Schema({
  id: { type: String, required: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  label: { type: String, default: "Proceed" },
  priority: { type: Number, default: 0 },
  isDefault: { type: Boolean, default: false },
  condition: { type: mongoose.Schema.Types.Mixed, default: null },
}, { _id: false });

const workflowVersionSchema = new mongoose.Schema({
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
  versionNumber: { type: Number, required: true },
  publishedAt: { type: Date, default: null },
  startStepId: { type: String, required: true },
  nodes: [nodeSchema],
  edges: [edgeSchema],
}, { timestamps: true });

export default mongoose.model("WorkflowVersion", workflowVersionSchema);
