import Service from "../models/Service.js";
import WorkflowVersion from "../models/WorkflowVersion.js";
import User from "../models/User.js";
import { createWorkflowVersion, publishWorkflowVersion } from "../services/workflow.service.js";
import { validateWorkflow } from "../services/workflowValidation.js";

export async function createService(req, res) {
  try {
    const { name, formSchema, description, status } = req.body;
    const trimmedName = typeof name === "string" ? name.trim() : "";
    if (!trimmedName) return res.status(400).json({ error: "name is required" });
    const service = await Service.create({
      name: trimmedName,
      description: typeof description === "string" ? description : "",
      status: status === "inactive" ? "inactive" : "active",
      formSchema: formSchema || { fields: [] },
    });
    res.status(201).json(service);
  } catch (err) {
    if (err?.code === 11000 && err?.keyPattern?.name) {
      return res.status(400).json({ error: "Service name already exists" });
    }
    res.status(500).json({ error: err.message });
  }
}

export async function updateService(req, res) {
  try {
    const { name, description, status } = req.body;
    const update = {};
    if (name != null) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({ error: "name is required" });
      }
      update.name = trimmedName;
    }
    if (description != null) {
      update.description = String(description);
    }
    if (status != null) {
      update.status = status === "inactive" ? "inactive" : "active";
    }
    const service = await Service.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true },
    );
    if (!service) return res.status(404).json({ error: "Service not found" });
    res.json(service);
  } catch (err) {
    if (err?.code === 11000 && err?.keyPattern?.name) {
      return res.status(400).json({ error: "Service name already exists" });
    }
    res.status(500).json({ error: err.message });
  }
}

export async function createWorkflow(req, res) {
  try {
    const { serviceId, nodes, edges, startStepId } = req.body;
    if (!serviceId) return res.status(400).json({ message: "serviceId is required", errors: ["serviceId is required"] });
    const validation = validateWorkflow({ nodes: nodes || [], edges: edges || [], startStepId });
    if (!validation.valid) {
      return res.status(400).json({ message: "Workflow validation failed", errors: validation.errors });
    }
    const wv = await createWorkflowVersion(serviceId, nodes, edges, startStepId);
    res.status(201).json(wv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function publishWorkflow(req, res) {
  try {
    const wv = await publishWorkflowVersion(req.params.id);
    res.json(wv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getService(req, res) {
  try {
    const service = await Service.findById(req.params.id)
      .populate("activeWorkflowVersionId");
    if (!service) return res.status(404).json({ error: "Service not found" });
    res.json(service);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listWorkflowsForService(req, res) {
  try {
    const list = await WorkflowVersion.find({ serviceId: req.params.serviceId })
      .sort({ versionNumber: -1 })
      .lean();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listUsers(req, res) {
  try {
    const users = await User.find().select("_id name email").lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
