import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  description: { type: String, default: "" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  formSchema: { type: mongoose.Schema.Types.Mixed, default: { fields: [] } },
  activeWorkflowVersionId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowVersion", default: null },
}, { timestamps: true });

export default mongoose.model("Service", serviceSchema);
