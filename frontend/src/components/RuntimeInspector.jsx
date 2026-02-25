import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/Card.jsx";
import { Badge } from "./ui/Badge.jsx";

export function RuntimeInspector({ requestId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!requestId) return;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const res = await fetch(`/api/debug/runtime/${requestId}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || res.statusText);
        }
        const json = await res.json();
        setData(json);
      } catch (err) {
        setError(err?.message || "Failed to load runtime");
        setData(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [requestId]);

  if (!requestId) return null;

  return (
    <Card className="mt-4">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Runtime inspector</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && (
          <p className="text-sm text-muted-foreground">Loading runtime…</p>
        )}
        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}
        {data && (
          <>
            {/* Active tokens */}
            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Active tokens</p>
              {!(data.workflowRuntime?.activeTokens || []).length ? (
                <p className="text-xs text-muted-foreground">No active tokens.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="px-3 py-2 text-left font-medium">Token ID</th>
                        <th className="px-3 py-2 text-left font-medium">Current node</th>
                        <th className="px-3 py-2 text-left font-medium">Parent gateway</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.workflowRuntime.activeTokens || []).map((t) => (
                        <tr key={t.id} className="border-b border-border last:border-0">
                          <td className="px-3 py-1 font-mono text-[11px]">{t.id}</td>
                          <td className="px-3 py-1">{t.currentNodeId}</td>
                          <td className="px-3 py-1 text-muted-foreground">{t.parentGatewayId || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Merge state */}
            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Merge state</p>
              {!data.workflowRuntime?.mergeState ||
              !Object.keys(data.workflowRuntime.mergeState).length ? (
                <p className="text-xs text-muted-foreground">No merge state recorded.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="px-3 py-2 text-left font-medium">Merge node</th>
                        <th className="px-3 py-2 text-left font-medium">Arrived</th>
                        <th className="px-3 py-2 text-left font-medium">Expected</th>
                        <th className="px-3 py-2 text-left font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(data.workflowRuntime.mergeState || {}).map(
                        ([mergeNodeId, state]) => {
                          const arrived = state?.arrived ?? 0;
                          const expected = state?.expected ?? 0;
                          const done = expected && arrived >= expected;
                          return (
                            <tr key={mergeNodeId} className="border-b border-border last:border-0">
                              <td className="px-3 py-1">{mergeNodeId}</td>
                              <td className="px-3 py-1">{arrived}</td>
                              <td className="px-3 py-1">{expected || "?"}</td>
                              <td className="px-3 py-1">
                                <Badge
                                  variant={done ? "success" : "warning"}
                                  className="rounded-full px-2 py-0.5 text-[10px]"
                                >
                                  {done ? "Completed" : "Waiting"}
                                </Badge>
                              </td>
                            </tr>
                          );
                        }
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Current steps */}
            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Current steps</p>
              {!(data.currentSteps || []).length ? (
                <p className="text-xs text-muted-foreground">No current steps.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="px-3 py-2 text-left font-medium">Step</th>
                        <th className="px-3 py-2 text-left font-medium">Status</th>
                        <th className="px-3 py-2 text-left font-medium">Assignees</th>
                        <th className="px-3 py-2 text-left font-medium">Started</th>
                        <th className="px-3 py-2 text-left font-medium">Completed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.currentSteps || []).map((s, idx) => (
                        <tr key={idx} className="border-b border-border last:border-0">
                          <td className="px-3 py-1">{s.stepId}</td>
                          <td className="px-3 py-1">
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
                              className="rounded-full px-2 py-0.5 text-[10px]"
                            >
                              {s.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-1 text-muted-foreground">
                            {(s.assigneeUserIds || []).length
                              ? (s.assigneeUserIds || []).length
                              : "—"}
                          </td>
                          <td className="px-3 py-1 text-muted-foreground">
                            {s.startedAt ? new Date(s.startedAt).toLocaleString() : "—"}
                          </td>
                          <td className="px-3 py-1 text-muted-foreground">
                            {s.completedAt ? new Date(s.completedAt).toLocaleString() : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}

