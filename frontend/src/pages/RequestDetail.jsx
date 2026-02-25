import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { client } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Badge } from "../components/ui/Badge.jsx";
import { Alert } from "../components/ui/Alert.jsx";
import { WorkflowProgressBar } from "../components/WorkflowProgressBar.jsx";
import { RuntimeInspector } from "../components/RuntimeInspector.jsx";

function statusVariant(status) {
  if (status === "IN_PROGRESS" || status === "ACTIVE") return "info";
  if (status === "COMPLETED") return "success";
  if (status === "REJECTED") return "error";
  return "secondary";
}

export default function RequestDetail() {
  const { id } = useParams();
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [showRuntime, setShowRuntime] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await client.getRequest(id);
        setRequest(data);
        setError("");
      } catch (err) {
        setRequest(null);
        setError(err?.message || "Failed to load request");
      }
    })();
  }, [id]);

  if (!request && !error) return (
    <div className="flex items-center justify-center p-12">
      <p className="text-muted-foreground">Loading…</p>
    </div>
  );

  if (error) return (
    <div className="p-6">
      <Alert variant="error">{error}</Alert>
    </div>
  );

  const currentSteps = request.currentSteps || [];
  const history = request.history || [];
  const workflowVersion = request.workflowVersionId;

  return (
    <div className="max-w-3xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Request {String(request._id).slice(-8)}</h1>
          <p className="text-muted-foreground mt-1 text-sm">Request details and workflow progress</p>
        </div>
        <button
          type="button"
          onClick={() => setShowRuntime((v) => !v)}
          className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium shadow-xs hover:bg-muted"
        >
          {showRuntime ? "Hide runtime inspector" : "Show runtime inspector"}
        </button>
      </div>

      <WorkflowProgressBar history={history} />

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Service</p>
              <p className="font-medium">{request.serviceId?.name || request.serviceId}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Requestor</p>
              <p className="font-medium">
                {request.requestorId?.name || request.requestorId?.email || request.requestorId}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Status</p>
              <Badge variant={statusVariant(request.status)}>
                {request.status === "IN_PROGRESS" ? "Active" : request.status}
              </Badge>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Created</p>
              <p className="font-medium">
                {request.createdAt ? new Date(request.createdAt).toLocaleString() : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Updated</p>
              <p className="font-medium">
                {request.updatedAt ? new Date(request.updatedAt).toLocaleString() : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium uppercase">Workflow version</p>
              <p className="font-medium">
                {workflowVersion?.versionNumber != null ? `v${workflowVersion.versionNumber}` : "—"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {showRuntime && <RuntimeInspector requestId={String(request._id)} />}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Current steps</CardTitle>
          <p className="text-sm text-muted-foreground">Active workflow steps</p>
        </CardHeader>
        <CardContent>
          {currentSteps.length === 0 ? (
            <p className="text-muted-foreground text-sm">No active steps.</p>
          ) : (
            <ul className="space-y-3">
              {currentSteps.map((s, i) => (
                <li key={i} className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <span className="font-medium">Step {s.stepId}</span>
                    <Badge variant={s.status === "ACTIVE" ? "info" : "secondary"} className="ml-2">
                      {s.status}
                    </Badge>
                  </div>
                  {s.status === "ACTIVE" && (
                    <Link
                      to={`/tasks/${String(request._id)}/${s.stepId}`}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
                    >
                      Open task
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>History</CardTitle>
          <p className="text-sm text-muted-foreground">Workflow execution timeline</p>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-muted-foreground text-sm">No history entries.</p>
          ) : (
            <div className="relative space-y-0">
              {history.map((h, i) => (
                <div key={i} className="flex gap-4 pb-6 last:pb-0">
                  <div className="flex flex-col items-center">
                    <div className="h-3 w-3 rounded-full bg-primary" />
                    {i < history.length - 1 && (
                      <div className="mt-1 h-full w-px bg-border" />
                    )}
                  </div>
                  <div className="flex-1 pt-0.5">
                    <p className="text-sm font-medium">{h.type}</p>
                    <p className="text-muted-foreground text-xs">{new Date(h.at).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
