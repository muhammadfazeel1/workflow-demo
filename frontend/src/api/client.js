const BASE = "/api";

/** Safe JSON parse; never throw from response body. */
async function parseResponse(res) {
  const text = await res.text();
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/** Return only string for error message to avoid circular refs. */
function errorMessage(data, fallback) {
  if (data?.errors && Array.isArray(data.errors) && data.errors.length) {
    const msg = data.message && typeof data.message === "string" ? data.message + ": " : "";
    return msg + data.errors.join("; ");
  }
  const e = data?.error;
  if (typeof e === "string") return e;
  if (e != null && typeof e === "object" && typeof e.message === "string") return e.message;
  if (data?.message && typeof data.message === "string") return data.message;
  return fallback || "Request failed";
}

export async function api(path, options = {}) {
  const { body, ...rest } = options;
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...rest,
    body: body != null ? body : options.body,
  });
  const data = await parseResponse(res);
  if (!res.ok) throw new Error(errorMessage(data, res.statusText));
  return data;
}

export const seed = {
  users: () => api("/seed/users", { method: "POST" }),
  listUsers: () => api("/seed/users"),
  demoService: () => api("/seed/demo-service", { method: "POST" }),
};

function safeStringify(obj) {
  try {
    return JSON.stringify(obj);
  } catch {
    return "{}";
  }
}

export const admin = {
  createService: (body) => api("/admin/services", { method: "POST", body: safeStringify(body) }),
  updateService: (id, body) => api(`/admin/services/${String(id)}`, { method: "PUT", body: safeStringify(body) }),
  createWorkflow: (body) => api("/admin/workflows", { method: "POST", body: safeStringify(body) }),
  publishWorkflow: (id) => api(`/admin/workflows/${String(id)}/publish`, { method: "POST" }),
  getService: (id) => api(`/admin/services/${String(id)}`),
  listWorkflowsByService: (serviceId) => api(`/admin/services/${String(serviceId)}/workflows`),
  listUsers: () => api("/admin/users"),
};

export const client = {
  listServices: () => api("/client/services"),
  getServiceForm: (id) => api(`/client/services/${String(id)}/form`),
  createRequest: (body) => api("/client/requests", { method: "POST", body: safeStringify(body) }),
  getRequest: (id) => api(`/client/requests/${String(id)}`),
  getAllRequests: (params = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        search.set(k, String(v));
      }
    });
    const qs = search.toString();
    return api(`/client/requests${qs ? `?${qs}` : ""}`);
  },
};

export const inbox = {
  getInbox: (userId) => api(`/inbox/${String(userId)}`),
  getTaskDetail: (requestId, stepId) => api(`/tasks/${String(requestId)}/${String(stepId)}`),
  performAction: (requestId, stepId, body) =>
    api(`/tasks/${String(requestId)}/${String(stepId)}/action`, { method: "POST", body: safeStringify(body) }),
};
