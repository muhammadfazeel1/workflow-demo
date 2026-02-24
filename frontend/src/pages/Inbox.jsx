import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { inbox, seed, admin } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { SelectField } from "../components/ui/SelectField.jsx";
import { Badge } from "../components/ui/Badge.jsx";

export default function Inbox() {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await seed.listUsers().catch(() => admin.listUsers().catch(() => []));
        const list = Array.isArray(res) ? res : (res?.users ?? []);
        setUsers(list);
        if (list.length && !selectedUser) setSelectedUser(String(list[0]._id ?? list[0].id ?? ""));
      } catch {
        setUsers([]);
      }
    })();
  }, []);

  const loadTasks = async (userId) => {
    if (!userId) return;
    setLoading(true);
    try {
      const list = await inbox.getInbox(userId);
      setTasks(list);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedUser) return;
    loadTasks(selectedUser);
  }, [selectedUser]);

  return (
    <div className="w-full px-6 py-6 space-y-6">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-2xl font-semibold">Inbox</h1>
          <p className="text-muted-foreground text-sm">
            Active tasks assigned to you
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadTasks(selectedUser)}
          className="inline-flex h-9 items-center justify-center rounded-md bg-secondary px-3 text-sm font-medium text-secondary-foreground shadow-sm hover:bg-secondary/80 disabled:opacity-50"
          disabled={!selectedUser || loading}
        >
          Refresh
        </button>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <SelectField
          label="View tasks as"
          id="user-select"
          value={selectedUser}
          onChange={setSelectedUser}
          options={users}
          placeholder="-- Select user --"
          className="max-w-xs"
        />
      </div>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-lg">Tasks</CardTitle>
        </CardHeader>
        <CardContent className="p-0 mt-2">
          {loading ? (
            <p className="text-muted-foreground py-8 text-center text-sm">Loading tasks…</p>
          ) : tasks.length === 0 && selectedUser ? (
            <p className="text-muted-foreground py-8 text-center text-sm">No active tasks.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="px-4 py-3 text-left font-medium">Service Name</th>
                    <th className="px-4 py-3 text-left font-medium">Request ID</th>
                    <th className="px-4 py-3 text-left font-medium">Task Title</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-left font-medium">Assigned To</th>
                    <th className="px-4 py-3 text-left font-medium">Created At</th>
                    <th className="px-4 py-3 text-left font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((t, i) => {
                    const req = t.request;
                    const step = t.step;
                    const serviceName = req?.serviceId?.name ?? "—";
                    const assignedNames =
                      (step?.assigneeUserIds || [])
                        .map((u) => u.name || u.email || "")
                        .filter(Boolean)
                        .join(", ") || "—";
                    const statusVariant =
                      step?.status === "ACTIVE"
                        ? "info"
                        : step?.status === "COMPLETED"
                        ? "success"
                        : step?.status === "REJECTED"
                        ? "error"
                        : "secondary";
                    return (
                      <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/50">
                        <td className="px-4 py-3">{serviceName}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <Link
                            to={`/requests/${String(t.requestId)}`}
                            className="text-primary hover:underline"
                          >
                            {String(t.requestId).slice(-8)}
                          </Link>
                        </td>
                        <td className="px-4 py-3">Step {step?.stepId}</td>
                        <td className="px-4 py-3">
                          <Badge variant={statusVariant}>{step?.status || "ACTIVE"}</Badge>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{assignedNames}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {req?.createdAt ? new Date(req.createdAt).toLocaleString() : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/tasks/${t.requestId}/${t.stepId}`}
                            className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
                          >
                            Open Task
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
