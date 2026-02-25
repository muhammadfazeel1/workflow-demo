import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { inbox } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Alert } from "../components/ui/Alert.jsx";
import { FormField } from "../components/ui/FormField.jsx";
import { SelectField } from "../components/ui/SelectField.jsx";
import { Dialog } from "../components/ui/dialog.jsx";
import { Badge } from "../components/ui/Badge.jsx";
import { WorkflowProgressBar } from "../components/WorkflowProgressBar.jsx";

export default function TaskAction() {
  const { requestId, stepId } = useParams();
  const [task, setTask] = useState(null);
  const [actorId, setActorId] = useState("");
  const [actionLabel, setActionLabel] = useState("");
  const [subFormData, setSubFormData] = useState({});
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await inbox.getTaskDetail(requestId, stepId);
        setTask(data);
        const assignees = data.step?.assigneeUserIds || [];
        if (assignees.length) setActorId(assignees[0]._id || assignees[0]);
      } catch {
        setTask(null);
      }
    })();
  }, [requestId, stepId]);

  const submitAction = async () => {
    setStatus("");
    setLoading(true);
    try {
      await inbox.performAction(requestId, stepId, {
        actorId,
        actionLabel,
        subFormData,
      });
      setStatus("Action completed.");
    } catch (err) {
      setStatus("Error: " + (err?.message && typeof err.message === "string" ? err.message : "Action failed"));
    } finally {
      setLoading(false);
    }
  };

  if (!task) return (
    <div className="flex items-center justify-center p-12">
      <p className="text-muted-foreground">Loading…</p>
    </div>
  );

  const renderField = (f) => {
    if (f.type === "number") {
      return (
        <Input
          type="number"
          value={subFormData[f.name] ?? ""}
          onChange={(e) => setSubFormData({ ...subFormData, [f.name]: Number(e.target.value) })}
          className="max-w-xs"
        />
      );
    }
    return (
      <Input
        type="text"
        value={subFormData[f.name] ?? ""}
        onChange={(e) => setSubFormData({ ...subFormData, [f.name]: e.target.value })}
        className="max-w-xs"
      />
    );
  };

  const schema = task.node?.subFormSchema?.fields || [];
  const assignees = task.step?.assigneeUserIds || [];
  const allowedActions = task.allowedActions || [];
  const isSuccess = status && !status.startsWith("Error");
  const request = task.request;
  const workflowVersion = request?.workflowVersionId;
  const allSteps = (workflowVersion?.nodes || []).map((n) => n.id);
  const currentStepIds = (request?.currentSteps || []).map((s) => s.stepId);
  const completedStepIds = (request?.history || [])
    .filter((h) => h.type === "STEP_COMPLETED" && h.meta?.stepId)
    .map((h) => h.meta.stepId);
  const workflowRuntime = request?.workflowRuntime || {};
  const mergeEntries = Object.entries(workflowRuntime.mergeState || {});
  const activeTokenCount = Array.isArray(workflowRuntime.activeTokens) ? workflowRuntime.activeTokens.length : 0;
  const completedNodesList = Array.isArray(workflowRuntime.completedNodes) ? workflowRuntime.completedNodes : [];

  return (
    <div className="w-full px-6 py-6 space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{task.node?.title || stepId}</h1>
            <p className="text-muted-foreground mt-1 text-sm">Request: {requestId}</p>
          </div>
        </div>
        <WorkflowProgressBar history={request.history || []} compact />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Task action */}
          <Card>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!actorId || !actionLabel) return;
              }}
            >
              <CardHeader className="pb-4">
                <CardTitle>Task action</CardTitle>
                <p className="text-sm text-muted-foreground">Select actor and action, then submit.</p>
              </CardHeader>
              <CardContent className="space-y-6">
                <SelectField
                  label="Act as"
                  id="actor"
                  value={actorId}
                  onChange={setActorId}
                  options={assignees}
                  placeholder="-- Select --"
                  required
                />

                {schema.length > 0 && (
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium">Form fields</h4>
                    {schema.map((f) => (
                      <FormField key={f.name} label={f.label || f.name} htmlFor={f.name}>
                        {renderField(f)}
                      </FormField>
                    ))}
                  </div>
                )}

                <SelectField
                  label="Action"
                  id="action"
                  value={actionLabel}
                  onChange={setActionLabel}
                  options={allowedActions}
                  placeholder="-- Select action --"
                  required
                />

                {status && (
                  <Alert variant={isSuccess ? "success" : "error"}>
                    {status}
                  </Alert>
                )}

                <div className="pt-2">
                  <Dialog
                    trigger={
                      <Button
                        type="submit"
                        disabled={loading || !actorId || !actionLabel}
                        className="w-full"
                      >
                        {loading ? "Submitting…" : "Submit"}
                      </Button>
                    }
                    title="Confirm action"
                    description={`Are you sure you want to perform "${actionLabel || "this"}" on this task?`}
                    confirmLabel="Confirm"
                    onConfirm={submitAction}
                  />
                </div>
              </CardContent>
            </form>
          </Card>

          {/* Active steps */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>Active steps</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(request?.currentSteps || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No active steps.</p>
              ) : (
                <ul className="space-y-1">
                  {(request.currentSteps || []).map((s, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-sm">
                      <Badge
                        variant={
                          s.status === "ACTIVE"
                            ? "info"
                            : s.status === "COMPLETED"
                            ? "success"
                            : s.status === "REJECTED"
                            ? "error"
                            : "secondary"
                        }
                        className="px-2 py-0 text-[10px]"
                      >
                        {s.status}
                      </Badge>
                      <span>{s.stepId}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Workflow progress */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>Workflow progress</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <ul className="space-y-1">
                {allSteps.map((id) => {
                  const isActive = currentStepIds.includes(id);
                  const isCompleted = completedStepIds.includes(id);
                  const variant = isActive ? "info" : isCompleted ? "success" : "secondary";
                  return (
                    <li key={id} className="flex items-center gap-2 text-sm">
                      <Badge variant={variant} className="px-2 py-0 text-[10px] rounded-full">
                        {isActive ? "ACTIVE" : isCompleted ? "COMPLETED" : "PENDING"}
                      </Badge>
                      <span>{id}</span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          {/* Workflow runtime debug */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Workflow Runtime Debug</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs font-medium uppercase text-muted-foreground">Active tokens</p>
                <p className="font-medium">{activeTokenCount}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-muted-foreground mb-1">Completed nodes</p>
                {completedNodesList.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None</p>
                ) : (
                  <ul className="text-sm text-muted-foreground list-disc list-inside">
                    {completedNodesList.map((id) => (
                      <li key={id}>{id}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-muted-foreground mb-1">Merge state</p>
                {mergeEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No merge state recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {mergeEntries.map(([mergeId, value]) => {
                      const expected = Array.isArray(value?.expectedStepIds)
                        ? value.expectedStepIds.length
                        : value?.expected ?? 0;
                      const arrived = Array.isArray(value?.completedStepIds)
                        ? value.completedStepIds.length
                        : value?.arrived ?? 0;
                      const statusLabel =
                        expected && arrived >= expected ? "Completed" : "Waiting";
                      return (
                        <div
                          key={mergeId}
                          className="rounded-md border border-border px-3 py-2 text-sm"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-medium">Merge {mergeId}</span>
                            <span className="text-xs text-muted-foreground">
                              {arrived}/{expected || "?"} branches
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">Status: {statusLabel}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Request overview on right column */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>Request overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Service</p>
                <p className="font-medium">{request?.serviceId?.name ?? "—"}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Request ID</p>
                <p className="font-mono text-xs">{String(request?._id || requestId).slice(-8)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Requestor</p>
                <p className="font-medium">
                  {request?.requestorId?.name ?? request?.requestorId?.email ?? "—"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Status</p>
                <Badge
                  variant={
                    request?.status === "COMPLETED"
                      ? "success"
                      : request?.status === "REJECTED"
                      ? "error"
                      : "info"
                  }
                  className="rounded-full px-3 py-0.5 text-xs"
                >
                  {request?.status ?? "IN_PROGRESS"}
                </Badge>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Created</p>
                <p className="font-medium">
                  {request?.createdAt ? new Date(request.createdAt).toLocaleString() : "—"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Last updated</p>
                <p className="font-medium">
                  {request?.updatedAt ? new Date(request.updatedAt).toLocaleString() : "—"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase text-muted-foreground">Workflow version</p>
                <p className="font-medium">
                  {workflowVersion?.versionNumber != null ? `v${workflowVersion.versionNumber}` : "—"}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
