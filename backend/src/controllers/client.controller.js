import Service from "../models/Service.js";
import Request from "../models/Request.js";
import { createRequest } from "../services/request.service.js";
import mongoose from "mongoose";

export async function listServices(req, res) {
  try {
    const services = await Service.find();
    res.json(services);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getServiceForm(req, res) {
  try {
    const service = await Service.findById(req.params.id);
    if (!service) return res.status(404).json({ error: "Service not found" });
    res.json(service.formSchema || { fields: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createClientRequest(req, res) {
  try {
    const { serviceId, requestorId, serviceFormData } = req.body;
    if (!serviceId || !requestorId) {
      return res.status(400).json({ error: "serviceId and requestorId are required" });
    }
    const { request, executionId } = await createRequest(serviceId, requestorId, serviceFormData);
    res.status(201).json({ requestId: request._id, executionId });
  } catch (err) {
    const status = err?.status === 400 ? 400 : 500;
    if (status === 400) {
      const message = err.message || "Failed to create request";
      const errors = Array.isArray(err.errors) && err.errors.length ? err.errors : [message];
      return res.status(400).json({ message, errors });
    }
    res.status(500).json({ error: err.message });
  }
}

export async function getRequest(req, res) {
  try {
    const request = await Request.findById(req.params.id)
      .populate("serviceId")
      .populate("requestorId")
      .populate("workflowVersionId")
      .populate("currentSteps.assigneeUserIds");
    if (!request) return res.status(404).json({ error: "Request not found" });
    res.json(request);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listRequests(req, res) {
  try {
    const {
      status,
      serviceId,
      requestorId,
      assignedToUserId,
      q,
      fromDate,
      toDate,
      page = 1,
      limit = 20,
    } = req.query;

    const query = {};

    if (status && status !== "ALL") {
      if (status === "ACTIVE") {
        query.status = "IN_PROGRESS";
      } else if (["COMPLETED", "REJECTED"].includes(status)) {
        query.status = status;
      }
    }
    if (serviceId) query.serviceId = serviceId;
    if (requestorId) query.requestorId = requestorId;
    if (assignedToUserId) {
      query["currentSteps.assigneeUserIds"] = assignedToUserId;
    }
    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate);
    }
    if (q && mongoose.Types.ObjectId.isValid(q)) {
      query._id = q;
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.max(parseInt(limit, 10) || 20, 1);
    const skip = (pageNum - 1) * limitNum;

    const [itemsRaw, total] = await Promise.all([
      Request.find(query)
        .populate("serviceId")
        .populate("requestorId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Request.countDocuments(query),
    ]);

    const items = itemsRaw.map((r) => ({
      _id: r._id,
      serviceId: r.serviceId?._id ?? r.serviceId,
      serviceName: r.serviceId?.name ?? null,
      requestorId: r.requestorId?._id ?? r.requestorId,
      requestorName: r.requestorId?.name ?? r.requestorId?.email ?? null,
      status: r.status,
      currentStepIds: (r.currentSteps || []).map((s) => s.stepId),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    res.json({
      items,
      page: pageNum,
      limit: limitNum,
      total,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
