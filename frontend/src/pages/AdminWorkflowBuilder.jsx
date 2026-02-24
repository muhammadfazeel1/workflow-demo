import { useState, useEffect, useCallback } from "react";
import { client, admin } from "../api/client.js";
import { validateWorkflowFrontend, getNode, normalizeConditionForUI, normalizeConditionForSave } from "../lib/workflowHelpers.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Alert } from "../components/ui/Alert.jsx";

const NODE_TYPES = ["task", "gateway", "merge", "end"];
const GATEWAY_TYPES = ["exclusive", "inclusive"];
const CONDITION_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "contains", "exists"];
const CONDITION_SOURCES = ["serviceForm", "request", "stepSubForm"];
const CONDITION_MODES = ["ALL", "ANY"];
const SUBFORM_FIELD_TYPES = ["text", "number", "select", "boolean"];
const CUSTOM_PATH_VALUE = "__custom__";

const emptyNode = () => ({ id: "", title: "", type: "task", assigneeUserIds: [] });
const emptyEdge = () => ({ id: "", from: "", to: "", label: "Proceed", priority: 0 });
const emptyRule = () => ({ source: "serviceForm", path: "", op: "eq", value: "" });
const emptySubformField = () => ({ name: "", label: "", type: "text", required: false, options: "" });

function getOutgoingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.from === nodeId);
}

export default function AdminWorkflowBuilder(props) {
  const controlled = props.controlled === true;
  const [internalNodes, setInternalNodes] = useState([{ id: "Task1", title: "Task 1", type: "task", assigneeUserIds: [] }, { id: "end", title: "End", type: "end" }]);
  const [internalEdges, setInternalEdges] = useState([{ id: "e1", from: "Task1", to: "end", label: "Proceed" }]);
  const [internalStartStepId, setInternalStartStepId] = useState("Task1");
  const [internalServiceId, setInternalServiceId] = useState("");
  const [internalServices, setInternalServices] = useState([]);
  const [internalWorkflows, setInternalWorkflows] = useState([]);
  const [internalUsers, setInternalUsers] = useState([]);
  const [internalServiceFormSchema, setInternalServiceFormSchema] = useState(null);
  const [internalStatus, setInternalStatus] = useState({ type: "", text: "" });
  const [internalValidationErrors, setInternalValidationErrors] = useState([]);
  const [internalValidationWarnings, setInternalValidationWarnings] = useState([]);
  const [internalLastCreatedId, setInternalLastCreatedId] = useState(null);
  const [activeTab, setActiveTab] = useState("nodes");
  const [editingSubformNodeIndex, setEditingSubformNodeIndex] = useState(null);
  const [editingEdgeConditionIndex, setEditingEdgeConditionIndex] = useState(null);
  const [showJson, setShowJson] = useState(false);
  const [jsonStr, setJsonStr] = useState("");

  const nodes = controlled ? (props.nodes ?? []) : internalNodes;
  const setNodes = controlled ? (props.setNodes ?? (() => {})) : setInternalNodes;
  const edges = controlled ? (props.edges ?? []) : internalEdges;
  const setEdges = controlled ? (props.setEdges ?? (() => {})) : setInternalEdges;
  const startStepId = controlled ? (props.startStepId ?? "Task1") : internalStartStepId;
  const setStartStepId = controlled ? (props.setStartStepId ?? (() => {})) : setInternalStartStepId;
  const serviceId = controlled ? (props.serviceId ?? "") : internalServiceId;
  const setServiceId = controlled ? (props.setServiceId ?? (() => {})) : setInternalServiceId;
  const services = controlled ? (props.services ?? []) : internalServices;
  const workflows = controlled ? (props.workflows ?? []) : internalWorkflows;
  const users = controlled ? (props.users ?? []) : internalUsers;
  const serviceFormSchema = controlled ? (props.serviceFormSchema ?? null) : internalServiceFormSchema;
  const status = controlled ? (props.status ?? { type: "", text: "" }) : internalStatus;
  const setStatus = controlled ? (() => {}) : setInternalStatus;
  const setStatusSuccess = controlled ? (props.setStatusSuccess ?? (() => {})) : (t) => { setInternalStatus({ type: "success", text: t }); setInternalValidationErrors([]); setInternalValidationWarnings([]); };
  const setStatusError = controlled ? (props.setStatusError ?? (() => {})) : (t) => setInternalStatus({ type: "error", text: t });
  const validationErrors = controlled ? (props.validationErrors ?? []) : internalValidationErrors;
  const setValidationErrors = controlled ? (props.setValidationErrors ?? (() => {})) : setInternalValidationErrors;
  const validationWarnings = controlled ? (props.validationWarnings ?? []) : internalValidationWarnings;
  const setValidationWarnings = controlled ? (props.setValidationWarnings ?? (() => {})) : setInternalValidationWarnings;
  const lastCreatedId = controlled ? (props.lastCreatedId ?? null) : internalLastCreatedId;

  const loadWorkflowsResolved = controlled ? (props.loadWorkflows ?? (() => {})) : loadWorkflowsInternal;
  const handleSaveResolved = controlled ? (props.handleSave ?? (() => {})) : null;
  const handlePublishResolved = controlled ? (props.handlePublish ?? (() => {})) : null;

  const loadServices = useCallback(async () => {
    try {
      const list = await client.listServices();
      setInternalServices(Array.isArray(list) ? list : []);
    } catch (err) {
      setInternalStatus({ type: "error", text: err?.message || "Failed to load services" });
    }
  }, []);

  const loadWorkflowsInternal = useCallback(async () => {
    if (!internalServiceId) { setInternalWorkflows([]); return; }
    try {
      const list = await admin.listWorkflowsByService(internalServiceId);
      setInternalWorkflows(Array.isArray(list) ? list : []);
    } catch (err) {
      setInternalStatus({ type: "error", text: err?.message || "Failed to load workflows" });
      setInternalWorkflows([]);
    }
  }, [internalServiceId]);

  const loadUsers = useCallback(async () => {
    try {
      const list = await admin.listUsers();
      setInternalUsers(Array.isArray(list) ? list : []);
    } catch {
      setInternalUsers([]);
    }
  }, []);

  useEffect(() => {
    if (controlled) return;
    loadServices();
    loadUsers();
  }, [controlled, loadServices, loadUsers]);
  useEffect(() => {
    if (controlled) return;
    loadWorkflowsInternal();
  }, [controlled, loadWorkflowsInternal]);
  useEffect(() => {
    if (controlled) return;
    if (!serviceId) { setInternalServiceFormSchema(null); return; }
    let cancelled = false;
    client.getServiceForm(serviceId).then((schema) => {
      if (!cancelled) setInternalServiceFormSchema(schema && typeof schema === "object" ? schema : null);
    }).catch(() => { if (!cancelled) setInternalServiceFormSchema(null); });
    return () => { cancelled = true; };
  }, [controlled, serviceId]);

  const loadWorkflowIntoBuilderLocal = useCallback((wv) => {
    if (!wv) return;
    const nList = Array.isArray(wv.nodes) && wv.nodes.length ? wv.nodes.map((n) => ({
      ...n,
      assigneeUserIds: (n.assigneeUserIds || []).map(String),
      subFormSchema: n.subFormSchema && typeof n.subFormSchema === "object" ? { fields: [...(n.subFormSchema.fields || [])] } : undefined,
    })) : [];
    const eList = (Array.isArray(wv.edges) ? wv.edges : []).map((e) => {
      const cond = normalizeConditionForUI(e.condition);
      return { ...e, condition: cond || e.condition || undefined };
    });
    setInternalNodes(nList);
    setInternalEdges(eList);
    setInternalStartStepId(wv.startStepId || nList[0]?.id || "Task1");
    setInternalStatus({ type: "", text: "" });
    setInternalValidationErrors([]);
  }, []);

  const loadWorkflowIntoBuilderResolved = controlled ? (props.loadWorkflowIntoBuilder ?? (() => {})) : loadWorkflowIntoBuilderLocal;

  const mergeNodeIds = nodes.filter((n) => n.type === "merge").map((n) => n.id);
  const taskNodeIds = nodes.filter((n) => n.type === "task").map((n) => n.id);
  const serviceFormFieldNames = (serviceFormSchema?.fields || []).map((f) => f.name).filter(Boolean);

  function getFieldTypeForRule(rule) {
    if (rule.source === "serviceForm") {
      const f = (serviceFormSchema?.fields || []).find((x) => x.name === rule.path);
      return f?.type ?? "text";
    }
    if (rule.source === "stepSubForm" && rule.stepId) {
      const node = getNode(nodes, rule.stepId);
      const f = (node?.subFormSchema?.fields || []).find((x) => x.name === rule.path);
      return f?.type ?? "text";
    }
    return "text";
  }

  const prepareEdgesForSave = (list) => {
    return (list || []).map((e) => {
      const edge = { ...e };
      if (edge._conditionMode != null && edge._conditionRules != null) {
        edge.condition = normalizeConditionForSave(edge.condition, edge._conditionMode, edge._conditionRules);
        delete edge._conditionMode;
        delete edge._conditionRules;
      }
      if (edge.condition && typeof edge.condition.value === "string" && /^-?\d+(\.\d+)?$/.test(String(edge.condition.value).trim())) {
        edge.condition = { ...edge.condition, value: Number(edge.condition.value) };
      }
      return edge;
    });
  };

  const handleSaveLocal = async (e) => {
    e?.preventDefault?.();
    setStatus({ type: "", text: "" });
    setValidationErrors([]);
    if (!serviceId) {
      setStatusError("Select a service first.");
      return;
    }
    const payloadNodes = nodes.filter((n) => n.id && n.type).map((n) => {
      const node = { ...n };
      if (node.subFormSchema?.fields) {
        node.subFormSchema = {
          fields: node.subFormSchema.fields.map((f) => {
            const field = { ...f };
            if (field.type === "select" && typeof field.options === "string") {
              field.options = field.options.split(",").map((s) => s.trim()).filter(Boolean);
            }
            return field;
          }),
        };
      }
      return node;
    });
    const payloadEdges = prepareEdgesForSave(edges.filter((e) => e.id && e.from && e.to));
    const startId = startStepId || payloadNodes[0]?.id;
    const validation = validateWorkflowFrontend(payloadNodes, payloadEdges, startId);
    setValidationWarnings(validation.warnings || []);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      setStatusError("Validation failed. Fix errors below before saving.");
      return;
    }
    try {
      const created = await admin.createWorkflow({
        serviceId,
        startStepId: startId,
        nodes: payloadNodes,
        edges: payloadEdges,
      });
      setLastCreatedId(created?._id ?? created?.id);
      setStatusSuccess("Workflow saved. Version " + (created?.versionNumber ?? created?._id) + ". You can Publish it below.");
      loadWorkflowsResolved();
    } catch (err) {
      const msg = err?.message || "Save failed";
      setStatusError(msg);
      if (msg.includes(";")) setValidationErrors(msg.split("; "));
    }
  };

  const handlePublishLocal = async (id) => {
    if (!id) return;
    setStatus({ type: "", text: "" });
    try {
      await admin.publishWorkflow(id);
      setStatusSuccess("Workflow published and set as active for this service.");
      loadWorkflowsResolved();
    } catch (err) {
      setStatusError(err?.message || "Publish failed");
    }
  };

  const addNode = () => {
    const n = emptyNode();
    n.id = "Node" + (nodes.length + 1);
    n.title = n.id;
    setNodes([...nodes, n]);
  };

  const moveNodeUp = (index) => {
    if (index <= 0) return;
    const next = [...nodes];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setNodes(next);
  };

  const moveNodeDown = (index) => {
    if (index >= nodes.length - 1) return;
    const next = [...nodes];
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    setNodes(next);
  };

  const updateNode = (index, field, value) => {
    const next = [...nodes];
    let v = value;
    if (field === "id" && typeof v === "string") v = v.replace(/\s/g, "");
    next[index] = { ...next[index], [field]: v };
    setNodes(next);
  };

  const removeNode = (index) => {
    const id = nodes[index]?.id;
    const refs = edges.filter((e) => e.from === id || e.to === id);
    if (refs.length) {
      setStatusError("Cannot delete node: " + refs.length + " edge(s) reference it. Remove or reassign those edges first.");
      return;
    }
    setNodes(nodes.filter((_, i) => i !== index));
    setStatus({ type: "", text: "" });
  };

  const addEdge = () => {
    const e = emptyEdge();
    e.id = "e" + (edges.length + 1);
    e.from = nodes[0]?.id || "";
    e.to = nodes.find((n) => n.type === "end")?.id || nodes[nodes.length - 1]?.id || "end";
    setEdges([...edges, e]);
  };

  const setEdge = (index, obj) => {
    const next = [...edges];
    next[index] = { ...next[index], ...obj };
    if (obj.isDefault === true) {
      const fromId = next[index].from;
      const fromNode = getNode(nodes, fromId);
      if (fromNode?.type === "gateway" && fromNode?.gatewayType === "exclusive") {
        next.forEach((e, i) => {
          if (i !== index && e.from === fromId) next[i] = { ...e, isDefault: false };
        });
      }
    }
    setEdges(next);
  };

  const updateSubformField = (nodeIndex, fieldIndex, key, value) => {
    const node = nodes[nodeIndex];
    const fields = [...(node?.subFormSchema?.fields || [])];
    if (!fields[fieldIndex]) return;
    fields[fieldIndex] = { ...fields[fieldIndex], [key]: value };
    updateNode(nodeIndex, "subFormSchema", { fields });
  };

  const addSubformField = (nodeIndex) => {
    const node = nodes[nodeIndex];
    const fields = [...(node?.subFormSchema?.fields || []), emptySubformField()];
    updateNode(nodeIndex, "subFormSchema", { fields });
  };

  const removeSubformField = (nodeIndex, fieldIndex) => {
    const node = nodes[nodeIndex];
    const fields = (node?.subFormSchema?.fields || []).filter((_, i) => i !== fieldIndex);
    updateNode(nodeIndex, "subFormSchema", { fields });
  };

  const getEdgeConditionUI = (edge) => {
    const cond = edge.condition;
    const mode = edge._conditionMode ?? (cond?.any ? "ANY" : "ALL");
    const rules = edge._conditionRules ?? (cond?.all ? [...cond.all] : cond?.any ? [...cond.any] : [emptyRule()]);
    return { mode, rules };
  };

  const setEdgeConditionUI = (index, mode, rules) => {
    setEdge(index, { _conditionMode: mode, _conditionRules: rules });
  };

  const addConditionRule = (edgeIndex) => {
    const { rules } = getEdgeConditionUI(edges[edgeIndex]);
    setEdgeConditionUI(edgeIndex, edges[edgeIndex]._conditionMode ?? "ALL", [...rules, emptyRule()]);
  };

  const updateConditionRule = (edgeIndex, ruleIndex, field, value) => {
    const { mode, rules } = getEdgeConditionUI(edges[edgeIndex]);
    const next = [...rules];
    next[ruleIndex] = { ...next[ruleIndex], [field]: value };
    setEdgeConditionUI(edgeIndex, mode, next);
  };

  const removeConditionRule = (edgeIndex, ruleIndex) => {
    const { mode, rules } = getEdgeConditionUI(edges[edgeIndex]);
    setEdgeConditionUI(edgeIndex, mode, rules.filter((_, i) => i !== ruleIndex));
  };

  const removeEdge = (index) => {
    setEdges(edges.filter((_, i) => i !== index));
    setEditingEdgeConditionIndex(null);
  };

  const applyJson = () => {
    try {
      const o = JSON.parse(jsonStr);
      if (Array.isArray(o.nodes)) setNodes(o.nodes);
      if (Array.isArray(o.edges)) setEdges(o.edges.map((e) => ({ ...e, condition: normalizeConditionForUI(e.condition) || e.condition })));
      if (o.startStepId) setStartStepId(o.startStepId);
      setStatusSuccess("JSON applied.");
    } catch (err) {
      setStatusError("Invalid JSON: " + (err?.message || "parse error"));
    }
  };

  const syncJsonFromState = () => {
    const edgesForJson = edges.map((e) => {
      const { _conditionMode, _conditionRules, ...rest } = e;
      if (_conditionMode && _conditionRules) rest.condition = normalizeConditionForSave(rest.condition, _conditionMode, _conditionRules);
      return rest;
    });
    setJsonStr(JSON.stringify({ serviceId, startStepId, nodes, edges: edgesForJson }, null, 2));
  };

  const onSaveClick = controlled ? (props.handleSave ?? (() => {})) : handleSaveLocal;
  const onPublishClick = controlled ? (props.handlePublish ?? (() => {})) : (id) => handlePublishLocal(id);

  return (
    <div>
      {!controlled && (
        <>
          <h2>Workflow Builder</h2>
          <div style={{ marginBottom: "1rem" }}>
            <label>Service: </label>
            <select value={serviceId} onChange={(e) => { setServiceId(e.target.value); setLastCreatedId(null); }}>
              <option value="">-- Select service --</option>
              {services.map((s, i) => (
                <option key={s._id ?? s.id ?? i} value={String(s._id ?? s.id ?? "")}>{s.name}</option>
              ))}
            </select>
          </div>
          {serviceId && (
            <>
              <h3>Workflow versions</h3>
              <table style={{ borderCollapse: "collapse", marginBottom: "1rem" }}>
                <thead>
                  <tr>
                    <th style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>Version</th>
                    <th style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>Published</th>
                    <th style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {workflows.map((w, i) => (
                    <tr key={w._id ?? w.id ?? i}>
                      <td style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>{w.versionNumber}</td>
                      <td style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>{w.publishedAt ? new Date(w.publishedAt).toISOString() : "—"}</td>
                      <td style={{ border: "1px solid #ccc", padding: "0.25rem 0.5rem" }}>
                        <button type="button" onClick={() => loadWorkflowIntoBuilderResolved(w)}>View/Edit</button>
                        {" "}
                        <button type="button" onClick={() => onPublishClick(w._id ?? w.id)}>Publish</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {workflows.length === 0 && <p>No workflow versions yet. Build below and Save.</p>}
            </>
          )}
        </>
      )}

      <h3>Builder</h3>
      <div style={{ marginBottom: "0.5rem" }}>
        <label>Start step: </label>
        <select value={startStepId} onChange={(e) => setStartStepId(e.target.value)}>
          {nodes.filter((n) => n.type === "task" || n.type === "gateway").map((n) => (
            <option key={n.id} value={n.id}>{n.id}</option>
          ))}
        </select>
      </div>

      <div style={{ marginBottom: "0.5rem" }}>
        <button type="button" onClick={() => setActiveTab("nodes")} style={{ marginRight: "0.5rem" }}>Nodes</button>
        <button type="button" onClick={() => setActiveTab("edges")}>Edges</button>
      </div>

      {validationErrors.length > 0 && (
        <Alert variant="error" className="mb-4">
          <strong>Validation errors:</strong>
          <ul className="mt-2 ml-4 list-disc">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </Alert>
      )}
      {validationWarnings.length > 0 && (
        <Alert variant="warning" className="mb-4">
          <strong>Warnings:</strong>
          <ul className="mt-2 ml-4 list-disc">
            {validationWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {activeTab === "nodes" && (
        <div>
          <button type="button" onClick={addNode}>Add node</button>
          <table style={{ borderCollapse: "collapse", width: "100%", marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>#</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>id (no spaces)</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>title</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>type</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>extra</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>order</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}></th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((n, i) => (
                <tr key={n.id || i}>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>{i + 1}</td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    <input value={n.id} onChange={(e) => updateNode(i, "id", e.target.value)} size={10} placeholder="required, unique" />
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    <input value={n.title ?? ""} onChange={(e) => updateNode(i, "title", e.target.value)} size={12} placeholder="required" />
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    <select value={n.type} onChange={(e) => updateNode(i, "type", e.target.value)}>
                      {NODE_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    {n.type === "task" && (
                      <>
                        <select
                          multiple
                          value={(n.assigneeUserIds || []).map(String)}
                          onChange={(e) => updateNode(i, "assigneeUserIds", Array.from(e.target.selectedOptions).map((o) => o.value))}
                          size={2}
                          title="At least one required"
                        >
                          {users.map((u) => (
                            <option key={u._id} value={String(u._id)}>{u.name}</option>
                          ))}
                        </select>
                        <button type="button" onClick={() => setEditingSubformNodeIndex(editingSubformNodeIndex === i ? null : i)} style={{ marginLeft: "0.5rem" }}>
                          {editingSubformNodeIndex === i ? "Hide subform" : "Subform fields"}
                        </button>
                      </>
                    )}
                    {n.type === "gateway" && (
                      <>
                        <select value={n.gatewayType ?? "exclusive"} onChange={(e) => updateNode(i, "gatewayType", e.target.value)}>
                          {GATEWAY_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        {n.gatewayType === "inclusive" && (
                          <>
                            <label style={{ marginLeft: "0.5rem" }}>merge:</label>
                            <select value={n.mergeNodeId ?? ""} onChange={(e) => updateNode(i, "mergeNodeId", e.target.value || undefined)} title="Required for inclusive">
                              <option value="">—</option>
                              {mergeNodeIds.map((mid) => (
                                <option key={mid} value={mid}>{mid}</option>
                              ))}
                            </select>
                          </>
                        )}
                      </>
                    )}
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    <button type="button" onClick={() => moveNodeUp(i)} disabled={i === 0}>↑</button>
                    <button type="button" onClick={() => moveNodeDown(i)} disabled={i === nodes.length - 1}>↓</button>
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                    <button type="button" onClick={() => removeNode(i)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {nodes.map((n, i) => (
            n.type === "task" && editingSubformNodeIndex === i && (
              <div key={i} style={{ border: "1px solid #ccc", padding: "0.5rem", marginTop: "0.5rem", background: "#f9f9f9" }}>
                <strong>Subform fields ({n.id})</strong>
                <p style={{ margin: "0.25rem 0", fontSize: "0.9rem" }}>Used for step subform and conditions on stepSubForm.</p>
                <table style={{ borderCollapse: "collapse", width: "100%", marginTop: "0.25rem" }}>
                  <thead>
                    <tr>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>name</th>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>label</th>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>type</th>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>required</th>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>options</th>
                      <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(n.subFormSchema?.fields || []).map((f, fi) => (
                      <tr key={fi}>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <input value={f.name} onChange={(e) => updateSubformField(i, fi, "name", e.target.value)} size={10} placeholder="name" />
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <input value={f.label ?? ""} onChange={(e) => updateSubformField(i, fi, "label", e.target.value)} size={8} placeholder="label" />
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <select value={f.type ?? "text"} onChange={(e) => updateSubformField(i, fi, "type", e.target.value)}>
                            {SUBFORM_FIELD_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <input type="checkbox" checked={!!f.required} onChange={(e) => updateSubformField(i, fi, "required", e.target.checked)} />
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <input value={f.options ?? (Array.isArray(f.options) ? f.options.join(", ") : "")} onChange={(e) => updateSubformField(i, fi, "options", e.target.value)} size={10} placeholder="a, b, c" disabled={f.type !== "select"} />
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                          <button type="button" onClick={() => removeSubformField(i, fi)}>Remove</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" onClick={() => addSubformField(i)} style={{ marginTop: "0.25rem" }}>Add field</button>
              </div>
            )
          ))}
        </div>
      )}

      {activeTab === "edges" && (
        <div>
          {edges.some((e) => getNode(nodes, e.from)?.gatewayType === "inclusive") && (
            <p style={{ marginBottom: "0.5rem", padding: "0.35rem", background: "#e8f4f8", border: "1px solid #0a7ea4", fontSize: "0.9rem" }}>
              Inclusive gateway: all matching edges will run in parallel. No default required.
            </p>
          )}
          <button type="button" onClick={addEdge}>Add edge</button>
          <table style={{ borderCollapse: "collapse", width: "100%", marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>id</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>from</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>to</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>label</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>priority</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}>default</th>
                <th style={{ border: "1px solid #ccc", padding: "0.25rem" }}></th>
              </tr>
            </thead>
            <tbody>
              {edges.map((e, i) => {
                const fromNode = getNode(nodes, e.from);
                const isExclusive = fromNode?.type === "gateway" && fromNode?.gatewayType === "exclusive";
                return (
                  <tr key={e.id || i}>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <input value={e.id ?? ""} onChange={(ev) => setEdge(i, { id: ev.target.value })} size={6} placeholder="required" />
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <select value={e.from ?? ""} onChange={(ev) => setEdge(i, { from: ev.target.value })}>
                        <option value="">—</option>
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>{n.id}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <select value={e.to ?? ""} onChange={(ev) => setEdge(i, { to: ev.target.value })}>
                        <option value="">—</option>
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>{n.id}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <input value={e.label ?? ""} onChange={(ev) => setEdge(i, { label: ev.target.value })} size={10} placeholder="required" />
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <input type="number" value={e.priority ?? 0} onChange={(ev) => setEdge(i, { priority: Number(ev.target.value) || 0 })} size={3} />
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      {isExclusive ? (
                        <label>
                          <input type="radio" name={`default_${e.from}`} checked={!!e.isDefault} onChange={() => setEdge(i, { isDefault: true })} />
                          Default
                        </label>
                      ) : (
                        <input type="checkbox" checked={!!e.isDefault} onChange={(ev) => setEdge(i, { isDefault: ev.target.checked })} title="Default (exclusive only)" />
                      )}
                    </td>
                    <td style={{ border: "1px solid #ccc", padding: "0.25rem" }}>
                      <button type="button" onClick={() => setEditingEdgeConditionIndex(editingEdgeConditionIndex === i ? null : i)}>
                        {editingEdgeConditionIndex === i ? "Hide condition" : "Condition"}
                      </button>
                      <button type="button" onClick={() => removeEdge(i)}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {edges.map((e, i) => (
            editingEdgeConditionIndex === i && (
              <div key={i} style={{ border: "1px solid #ccc", padding: "0.5rem", marginTop: "0.5rem", background: "#f9f9f9" }}>
                <strong>Condition (edge {e.id})</strong>
                <div style={{ marginTop: "0.25rem" }}>
                  <label>Mode: </label>
                  <select
                    value={getEdgeConditionUI(e).mode}
                    onChange={(ev) => setEdgeConditionUI(i, ev.target.value, getEdgeConditionUI(e).rules)}
                  >
                    {CONDITION_MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                {getEdgeConditionUI(e).rules.map((rule, ri) => {
                  const fromServiceForm = rule.source === "serviceForm";
                  const fromStepSubForm = rule.source === "stepSubForm";
                  const stepNode = fromStepSubForm && rule.stepId ? getNode(nodes, rule.stepId) : null;
                  const stepFieldNames = (stepNode?.subFormSchema?.fields || []).map((f) => f.name).filter(Boolean);
                  const pathIsCustom = fromServiceForm ? !serviceFormFieldNames.includes(rule.path) && rule.path !== "" : fromStepSubForm ? !stepFieldNames.includes(rule.path) && rule.path !== "" : true;
                  const fieldType = getFieldTypeForRule(rule);
                  return (
                    <div key={ri} style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem", alignItems: "center" }}>
                      <select value={rule.source} onChange={(ev) => updateConditionRule(i, ri, "source", ev.target.value)}>
                        {CONDITION_SOURCES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      {fromStepSubForm && (
                        <>
                          <select value={rule.stepId ?? ""} onChange={(ev) => updateConditionRule(i, ri, "stepId", ev.target.value || undefined)}>
                            <option value="">— step —</option>
                            {taskNodeIds.map((tid) => (
                              <option key={tid} value={tid}>{tid}</option>
                            ))}
                          </select>
                          {rule.stepId && stepFieldNames.length === 0 && (
                            <span style={{ color: "#c00", fontSize: "0.9rem" }}>Selected step has no subform fields</span>
                          )}
                        </>
                      )}
                      {fromServiceForm && (
                        <>
                          <select
                            value={serviceFormFieldNames.includes(rule.path) ? rule.path : CUSTOM_PATH_VALUE}
                            onChange={(ev) => {
                              const v = ev.target.value;
                              updateConditionRule(i, ri, "path", v === CUSTOM_PATH_VALUE ? "" : v);
                            }}
                          >
                            <option value="">— field —</option>
                            {serviceFormFieldNames.map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                            <option value={CUSTOM_PATH_VALUE}>Other/custom path</option>
                          </select>
                          {pathIsCustom && (
                            <input placeholder="custom path" value={rule.path ?? ""} onChange={(ev) => updateConditionRule(i, ri, "path", ev.target.value)} size={10} />
                          )}
                        </>
                      )}
                      {fromStepSubForm && rule.stepId && (
                        <>
                          <select
                            value={stepFieldNames.includes(rule.path) ? rule.path : CUSTOM_PATH_VALUE}
                            onChange={(ev) => {
                              const v = ev.target.value;
                              updateConditionRule(i, ri, "path", v === CUSTOM_PATH_VALUE ? "" : v);
                            }}
                          >
                            <option value="">— field —</option>
                            {stepFieldNames.map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                            <option value={CUSTOM_PATH_VALUE}>Other/custom path</option>
                          </select>
                          {(pathIsCustom || stepFieldNames.length === 0) && (
                            <input placeholder="path" value={rule.path ?? ""} onChange={(ev) => updateConditionRule(i, ri, "path", ev.target.value)} size={10} />
                          )}
                        </>
                      )}
                      {rule.source === "request" && (
                        <input placeholder="path" value={rule.path ?? ""} onChange={(ev) => updateConditionRule(i, ri, "path", ev.target.value)} size={10} />
                      )}
                      <select value={rule.op} onChange={(ev) => updateConditionRule(i, ri, "op", ev.target.value)}>
                        {CONDITION_OPS.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                      {rule.op !== "exists" && (
                        fieldType === "number"
                          ? <input type="number" placeholder="value" value={rule.value ?? ""} onChange={(ev) => updateConditionRule(i, ri, "value", ev.target.value === "" ? "" : Number(ev.target.value))} size={8} />
                          : <input type="text" placeholder="value" value={rule.value ?? ""} onChange={(ev) => updateConditionRule(i, ri, "value", ev.target.value)} size={8} />
                      )}
                      <button type="button" onClick={() => removeConditionRule(i, ri)}>Remove rule</button>
                    </div>
                  );
                })}
                <button type="button" onClick={() => addConditionRule(i)} style={{ marginTop: "0.5rem" }}>Add rule</button>
              </div>
            )
          ))}
        </div>
      )}

      <div style={{ marginTop: "1rem" }}>
        <button type="button" onClick={onSaveClick} disabled={!serviceId}>Save workflow (new version)</button>
      </div>

      {lastCreatedId && (
        <div style={{ marginTop: "0.5rem" }}>
          <button type="button" onClick={() => onPublishClick(lastCreatedId)}>Publish last created</button>
        </div>
      )}

      <div style={{ marginTop: "1rem" }}>
        <button type="button" onClick={() => { setShowJson(!showJson); if (!showJson) syncJsonFromState(); }}>{showJson ? "Hide" : "Show"} Advanced JSON</button>
        {showJson && (
          <div style={{ marginTop: "0.5rem" }}>
            <textarea value={jsonStr} onChange={(e) => setJsonStr(e.target.value)} rows={12} style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }} />
            <button type="button" onClick={applyJson}>Apply JSON</button>
            <button type="button" onClick={syncJsonFromState}>Sync from builder</button>
          </div>
        )}
      </div>

      {status.text && (
        <p style={{ marginTop: "1rem", color: status.type === "error" ? "red" : "green", fontWeight: status.type === "success" ? "bold" : "normal" }}>{status.text}</p>
      )}
    </div>
  );
}
