import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { client, admin } from "../api/client.js";
import { validateWorkflowFrontend, normalizeConditionForUI, normalizeConditionForSave, mapToReactFlow, mapFromReactFlow } from "../lib/workflowHelpers.js";
import { VisualWorkflowBuilder } from "../components/workflow/VisualWorkflowBuilder.jsx";
import AdminWorkflowBuilder from "./AdminWorkflowBuilder.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Alert } from "../components/ui/Alert.jsx";
import { Badge } from "../components/ui/Badge.jsx";

const emptyWorkflowNodes = () => [{ id: "Task1", title: "Task 1", type: "task", assigneeUserIds: [], position: { x: 100, y: 100 } }, { id: "end", title: "End", type: "end", position: { x: 100, y: 200 } }];
const emptyWorkflowEdges = () => [{ id: "e1", from: "Task1", to: "end", label: "Proceed" }];
const initialRF = mapToReactFlow(emptyWorkflowNodes(), emptyWorkflowEdges());

export default function WorkflowBuilderPage() {
  const [mode, setMode] = useState("visual"); // "visual" | "table" | "versions"
  const [nodes, setNodes] = useState(initialRF.rfNodes);
  const [edges, setEdges] = useState(initialRF.rfEdges);
  const [startStepId, setStartStepId] = useState("Task1");
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState("");
  const [workflows, setWorkflows] = useState([]);
  const [users, setUsers] = useState([]);
  const [serviceFormSchema, setServiceFormSchema] = useState(null);
  const [status, setStatus] = useState({ type: "", text: "" });
  const [validationErrors, setValidationErrors] = useState([]);
  const [validationWarnings, setValidationWarnings] = useState([]);
  const [lastCreatedId, setLastCreatedId] = useState(null);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState(null);
  const [activeWorkflowId, setActiveWorkflowId] = useState(null);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);

  const { nodes: workflowNodesForValidation, edges: workflowEdgesForValidation } = useMemo(
    () => mapFromReactFlow(nodes || [], edges || []),
    [nodes, edges]
  );
  const payloadNodesForValidation = useMemo(
    () => (workflowNodesForValidation || []).filter((n) => n.id && n.type),
    [workflowNodesForValidation]
  );
  const payloadEdgesForValidation = useMemo(
    () => (workflowEdgesForValidation || []).filter((e) => e.id && e.from && e.to),
    [workflowEdgesForValidation]
  );
  const startIdForValidation = startStepId || payloadNodesForValidation[0]?.id;
  const validationResult = useMemo(
    () => validateWorkflowFrontend(payloadNodesForValidation, payloadEdgesForValidation, startIdForValidation),
    [payloadNodesForValidation, payloadEdgesForValidation, startIdForValidation]
  );
  const isWorkflowValid = validationResult.valid;
  const liveValidationErrors = validationResult.errors || [];
  const liveValidationWarnings = validationResult.warnings || [];

  const loadServices = useCallback(async () => {
    try {
      const list = await client.listServices();
      setServices(Array.isArray(list) ? list : []);
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "Failed to load services" });
    }
  }, []);

  const loadWorkflows = useCallback(async () => {
    if (!serviceId) {
      setWorkflows([]);
      setActiveWorkflowId(null);
      return;
    }
    try {
      const [list, svc] = await Promise.all([
        admin.listWorkflowsByService(serviceId),
        admin.getService(serviceId),
      ]);
      setWorkflows(Array.isArray(list) ? list : []);
      const activeId =
        svc?.activeWorkflowVersionId?._id ??
        (typeof svc?.activeWorkflowVersionId === "string" ? svc.activeWorkflowVersionId : null);
      setActiveWorkflowId(activeId);
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "Failed to load workflows" });
      setWorkflows([]);
      setActiveWorkflowId(null);
    }
  }, [serviceId]);

  const loadUsers = useCallback(async () => {
    try {
      const list = await admin.listUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch {
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    loadServices();
    loadUsers();
  }, [loadServices, loadUsers]);
  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);
  useEffect(() => {
    if (!serviceId) {
      setServiceFormSchema(null);
      return;
    }
    let cancelled = false;
    client.getServiceForm(serviceId).then((schema) => {
      if (!cancelled) setServiceFormSchema(schema && typeof schema === "object" ? schema : null);
    }).catch(() => { if (!cancelled) setServiceFormSchema(null); });
    return () => { cancelled = true; };
  }, [serviceId]);

  const setStatusSuccess = (text) => {
    setStatus({ type: "success", text });
    setValidationErrors([]);
    setValidationWarnings([]);
  };
  const setStatusError = (text) => setStatus({ type: "error", text });

  const loadWorkflowIntoBuilder = useCallback((wv) => {
    if (!wv) return;
    const backendNodes = Array.isArray(wv.nodes) && wv.nodes.length
      ? wv.nodes.map((n) => ({
          ...n,
          assigneeUserIds: (n.assigneeUserIds || []).map(String),
          subFormSchema: n.subFormSchema && typeof n.subFormSchema === "object" ? { fields: [...(n.subFormSchema.fields || [])] } : undefined,
        }))
      : emptyWorkflowNodes();
    const eList = (Array.isArray(wv.edges) ? wv.edges : []).map((e) => {
      const cond = normalizeConditionForUI(e.condition);
      return { ...e, condition: cond || e.condition || undefined };
    });
    const { rfNodes: rfN, rfEdges: rfE } = mapToReactFlow(backendNodes, eList);
    setNodes(rfN);
    setEdges(rfE);
    setStartStepId(wv.startStepId || backendNodes[0]?.id || "Task1");
    setSelectedWorkflowId(wv._id ?? wv.id ?? null);
    setStatus({ type: "", text: "" });
    setValidationErrors([]);
  }, []);

  const prepareEdgesForSave = (list) => {
    return (list || []).map((e) => {
      const edge = { ...e };
      if (edge._conditionMode != null && edge._conditionRules != null) {
        edge.condition = normalizeConditionForSave(edge.condition, edge._conditionMode, edge._conditionRules);
        delete edge._conditionMode;
        delete edge._conditionRules;
      }
      return edge;
    });
  };

  const handleSave = useCallback(async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setStatus({ type: "", text: "" });
    setValidationErrors([]);
    if (!serviceId) {
      setStatusError("Select a service first.");
      return;
    }
    const { nodes: wfNodes, edges: wfEdges } = mapFromReactFlow(nodes, edges);
    const payloadNodes = wfNodes.filter((n) => n.id && n.type).map((n) => {
      const node = { ...n };
      if (node.position == null || typeof node.position !== "object" || typeof node.position.x !== "number" || typeof node.position.y !== "number") {
        node.position = { x: 0, y: 0 };
      }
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
    const payloadEdges = prepareEdgesForSave(
      (wfEdges || [])
        .filter((e) => e.id && e.from && e.to)
        .map((e) => ({
          ...e,
          // Trim labels on save but otherwise preserve exact strings.
          label: typeof e.label === "string" ? e.label.trim() : e.label,
        }))
    );
    const startId = startStepId || payloadNodes[0]?.id;
    const validation = validateWorkflowFrontend(payloadNodes, payloadEdges, startId);
    setValidationWarnings(validation.warnings || []);
    if (!validation.valid) {
      setValidationErrors(validation.errors || []);
      setStatusError("Validation failed. Fix errors below before saving.");
      return;
    }
    if (process.env.NODE_ENV !== "production") {
      console.log("[Workflow Save] Snapshot being sent:", {
        nodeCount: payloadNodes.length,
        edgeCount: payloadEdges.length,
        nodeIds: payloadNodes.map((n) => n.id),
        nodePositions: payloadNodes.slice(0, 5).map((n) => ({ id: n.id, position: n.position })),
        edgeIds: payloadEdges.map((e) => e.id),
      });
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
      loadWorkflows();
    } catch (err) {
      const msg = err?.message || "Save failed";
      setStatusError(msg);
      if (msg.includes(";")) setValidationErrors(msg.split("; "));
    }
  }, [nodes, edges, startStepId, serviceId, loadWorkflows]);

  const workflowForTable = useMemo(() => mapFromReactFlow(nodes, edges), [nodes, edges]);
  const setWorkflowNodesForTable = useCallback((updater) => {
    setNodes((prevNodes) => {
      const { nodes: wfNodes, edges: wfEdges } = mapFromReactFlow(prevNodes, edgesRef.current);
      const nextWfNodes = typeof updater === "function" ? updater(wfNodes) : updater;
      return mapToReactFlow(nextWfNodes, wfEdges).rfNodes;
    });
  }, []);
  const setWorkflowEdgesForTable = useCallback((updater) => {
    setEdges((prevEdges) => {
      const { nodes: wfNodes, edges: wfEdges } = mapFromReactFlow(nodesRef.current, prevEdges);
      const nextWfEdges = typeof updater === "function" ? updater(wfEdges) : updater;
      return mapToReactFlow(wfNodes, nextWfEdges).rfEdges;
    });
  }, []);

  const handlePublish = useCallback(async (id) => {
    if (!id) return;
    setStatus({ type: "", text: "" });
    try {
      await admin.publishWorkflow(id);
      setStatusSuccess("Workflow published and set as active for this service.");
      loadWorkflows();
    } catch (err) {
      setStatusError(err?.message || "Publish failed");
    }
  }, [loadWorkflows]);

  const onPublishClick = useCallback(() => {
    setStatus({ type: "", text: "" });
    if (lastCreatedId) {
      handlePublish(lastCreatedId);
      return;
    }
    if (selectedWorkflowId) {
      handlePublish(selectedWorkflowId);
      return;
    }
    setStatusError("Select a version to publish or save first.");
  }, [lastCreatedId, selectedWorkflowId, handlePublish]);

  const isVisualMode = mode === "visual";
  const hasValidationErrors = (liveValidationErrors.length > 0 || validationErrors.length > 0);

  const validationErrorList = liveValidationErrors.length ? liveValidationErrors : validationErrors;
  const validationWarningList = liveValidationWarnings.length ? liveValidationWarnings : validationWarnings;

  return (
    <div
      className={isVisualMode ? "workflow-builder-page workflow-builder-page--visual flex flex-col min-h-[400px]" : "workflow-builder-page p-6"}
      style={isVisualMode ? { height: "100vh" } : undefined}
    >
      <header className={`flex flex-wrap items-center gap-4 flex-shrink-0 py-4 ${isVisualMode ? "border-b border-border mb-0" : "mb-6"}`}>
        <h2 className="text-xl font-semibold">Workflow Builder</h2>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">Service</label>
          <select
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setLastCreatedId(null); setSelectedWorkflowId(null); }}
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm min-w-[180px]"
          >
            <option value="">-- Select service --</option>
            {services.map((s, i) => (
              <option key={s._id ?? s.id ?? i} value={String(s._id ?? s.id ?? "")}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-1">
          <Button
            variant={mode === "visual" ? "default" : "outline"}
            size="sm"
            onClick={() => setMode("visual")}
          >
            Visual Builder
          </Button>
          <Button
            variant={mode === "table" ? "default" : "outline"}
            size="sm"
            onClick={() => setMode("table")}
          >
            Table Builder
          </Button>
          <Button
            variant={mode === "versions" ? "default" : "outline"}
            size="sm"
            onClick={() => setMode("versions")}
          >
            Versions
          </Button>
        </div>
        <Button onClick={handleSave} disabled={!serviceId || !isWorkflowValid} size="sm" title={!serviceId ? "Select a service" : !isWorkflowValid ? "Fix validation errors" : ""}>
          Save workflow (new version)
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onPublishClick}
          disabled={!serviceId || !isWorkflowValid || hasValidationErrors}
          title={
            !serviceId
              ? "Select a service"
              : !isWorkflowValid || hasValidationErrors
              ? "Fix validation errors before publishing"
              : ""
          }
        >
          Publish
        </Button>
        {activeWorkflowId && (
          <Badge variant="success" className="ml-auto">
            Active version:{" "}
            {workflows.find((w) => String(w._id ?? w.id) === String(activeWorkflowId))?.versionNumber
              ? `v${workflows.find((w) => String(w._id ?? w.id) === String(activeWorkflowId))?.versionNumber}`
              : "—"}
          </Badge>
        )}
        {status.text && (
          <Alert variant={status.type === "error" ? "error" : "success"} className="flex-1 min-w-0 max-w-md">
            {status.text}
          </Alert>
        )}
      </header>

      {validationErrorList.length > 0 && (
        <Alert variant="error" className="flex-shrink-0 mb-4">
          <strong>Validation errors:</strong>
          <ul className="mt-2 ml-4 list-disc">
            {validationErrorList.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </Alert>
      )}
      {validationWarningList.length > 0 && (
        <Alert variant="warning" className="flex-shrink-0 mb-4">
          <strong>Warnings:</strong>
          <ul className="mt-2 ml-4 list-disc">
            {validationWarningList.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {isVisualMode && (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <VisualWorkflowBuilder
            nodes={nodes}
            edges={edges}
            setNodes={setNodes}
            setEdges={setEdges}
            startStepId={startStepId}
            setStartStepId={setStartStepId}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            onSelectNode={setSelectedNodeId}
            onSelectEdge={setSelectedEdgeId}
            users={users}
            serviceFormSchema={serviceFormSchema}
          />
        </div>
      )}

      {mode === "table" && (
        <div className="mt-4">
          <AdminWorkflowBuilder
            controlled
            nodes={workflowForTable.nodes}
            setNodes={setWorkflowNodesForTable}
            edges={workflowForTable.edges}
            setEdges={setWorkflowEdgesForTable}
            startStepId={startStepId}
            setStartStepId={setStartStepId}
            serviceId={serviceId}
            setServiceId={setServiceId}
            services={services}
            workflows={workflows}
            loadWorkflows={loadWorkflows}
            users={users}
            serviceFormSchema={serviceFormSchema}
            status={status}
            setStatusSuccess={setStatusSuccess}
            setStatusError={setStatusError}
            validationErrors={validationErrors}
            setValidationErrors={setValidationErrors}
            validationWarnings={validationWarnings}
            setValidationWarnings={setValidationWarnings}
            lastCreatedId={lastCreatedId}
            loadWorkflowIntoBuilder={loadWorkflowIntoBuilder}
            handleSave={handleSave}
            handlePublish={handlePublish}
          />
        </div>
      )}

      {mode === "versions" && (
        <div className="mt-4">
          <WorkflowVersionsTab
            workflows={workflows}
            activeWorkflowId={activeWorkflowId}
            onView={loadWorkflowIntoBuilder}
            onPublish={handlePublish}
          />
        </div>
      )}

    </div>
  );
}

function WorkflowVersionsTab({ workflows, activeWorkflowId, onView, onPublish }) {
  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Workflow versions</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-2 text-left font-medium">Version</th>
                <th className="px-4 py-2 text-left font-medium">Published</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-left font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {workflows.map((w, i) => {
                const id = String(w._id ?? w.id ?? i);
                const isActive = activeWorkflowId && String(activeWorkflowId) === id;
                const isPublished = !!w.publishedAt;
                return (
                  <tr
                    key={id}
                    className={`border-b border-border last:border-0 hover:bg-muted/40 ${
                      isActive ? "bg-emerald-50 dark:bg-emerald-950/30" : ""
                    }`}
                  >
                    <td className="px-4 py-2 font-medium">v{w.versionNumber}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {isPublished ? new Date(w.publishedAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-2">
                      {isActive ? (
                        <Badge variant="success" className="rounded-full px-2.5 py-0.5 text-[11px]">
                          ACTIVE
                        </Badge>
                      ) : isPublished ? (
                        <Badge variant="info" className="rounded-full px-2.5 py-0.5 text-[11px]">
                          Published
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="rounded-full px-2.5 py-0.5 text-[11px]">
                          Draft
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => onView(w)}
                        >
                          View / Edit
                        </Button>
                        <Button
                          type="button"
                          variant={isActive ? "secondary" : "outline"}
                          size="xs"
                          onClick={() => onPublish(w._id ?? w.id)}
                        >
                          {isActive ? "Republish" : "Publish"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {workflows.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-sm text-muted-foreground"
                  >
                    No workflow versions yet. Save a workflow to create a new version.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
