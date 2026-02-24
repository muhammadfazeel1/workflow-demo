import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { client } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/Badge.jsx";
import { Alert } from "../components/ui/Alert.jsx";
const STATUS_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Rejected" },
];

function StatusBadge({ status }) {
  const label = status === "IN_PROGRESS" ? "Active" : status;
  const variant =
    status === "IN_PROGRESS" ? "info" :
    status === "COMPLETED" ? "success" :
    status === "REJECTED" ? "error" :
    "secondary";
  return <Badge variant={variant}>{label}</Badge>;
}

export default function AllRequests() {
  const [services, setServices] = useState([]);
  const [status, setStatus] = useState("ALL");
  const [serviceId, setServiceId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const list = await client.listServices();
        setServices(Array.isArray(list) ? list : []);
      } catch {
        setServices([]);
      }
    })();
  }, []);

  const load = async (overrides = {}) => {
    setLoading(true);
    setError("");
    try {
      const params = {
        status,
        serviceId,
        fromDate,
        toDate,
        q,
        page,
        limit,
        ...overrides,
      };
      const data = await client.getAllRequests(params);
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(typeof data.total === "number" ? data.total : 0);
    } catch (err) {
      setItems([]);
      setTotal(0);
      setError(err?.message || "Failed to load requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, serviceId, fromDate, toDate, q, page]);

  const handleApply = (e) => {
    e.preventDefault();
    setPage(1);
    load({ page: 1 });
  };

  const handleClear = () => {
    setStatus("ALL");
    setServiceId("");
    setFromDate("");
    setToDate("");
    setQ("");
    setPage(1);
    load({ status: "ALL", serviceId: "", fromDate: "", toDate: "", q: "", page: 1 });
  };

  const totalPages = total && limit ? Math.max(Math.ceil(total / limit), 1) : 1;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">All Requests</h1>
        <p className="text-muted-foreground mt-1 text-sm">Filter and browse all requests.</p>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Filters</CardTitle>
          <p className="text-sm text-muted-foreground">Apply filters to narrow results</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleApply} className="flex flex-wrap gap-4">
            <div className="grid gap-2 grid-cols-[auto_1fr] items-center">
              <label className="text-sm font-medium">Status</label>
              <select
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-2 grid-cols-[auto_1fr] items-center">
              <label className="text-sm font-medium">Service</label>
              <select
                value={serviceId}
                onChange={(e) => { setServiceId(e.target.value); setPage(1); }}
                className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                <option value="">All</option>
                {services.map((s, i) => (
                  <option key={s._id ?? s.id ?? i} value={String(s._id ?? s.id ?? "")}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-2 grid-cols-[auto_1fr] items-center">
              <label className="text-sm font-medium">From</label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                className="h-9"
              />
            </div>
            <div className="grid gap-2 grid-cols-[auto_1fr] items-center">
              <label className="text-sm font-medium">To</label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                className="h-9"
              />
            </div>
            <div className="grid gap-2 grid-cols-[auto_1fr] items-center min-w-[180px]">
              <label className="text-sm font-medium">Search (ID)</label>
              <Input
                type="text"
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(1); }}
                placeholder="Request ID"
              />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit">Apply</Button>
              <Button type="button" variant="outline" onClick={handleClear}>Clear</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="error">{error}</Alert>
      )}

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <p className="text-muted-foreground text-sm">Loading…</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="px-4 py-3 text-left font-medium">Request</th>
                      <th className="px-4 py-3 text-left font-medium">Service</th>
                      <th className="px-4 py-3 text-left font-medium">Requestor</th>
                      <th className="px-4 py-3 text-left font-medium">Status</th>
                      <th className="px-4 py-3 text-left font-medium">Current steps</th>
                      <th className="px-4 py-3 text-left font-medium">Created</th>
                      <th className="px-4 py-3 text-left font-medium">Updated</th>
                      <th className="px-4 py-3 text-left font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r._id} className="border-b border-border hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs">{String(r._id).slice(-8)}</td>
                        <td className="px-4 py-3">{r.serviceName || r.serviceId}</td>
                        <td className="px-4 py-3">{r.requestorName || r.requestorId}</td>
                        <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                        <td className="px-4 py-3 text-muted-foreground">{(r.currentStepIds || []).join(", ") || "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{r.createdAt ? new Date(r.createdAt).toLocaleString() : "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{r.updatedAt ? new Date(r.updatedAt).toLocaleString() : "—"}</td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/requests/${String(r._id)}`}
                            className="text-primary hover:underline font-medium"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                    {items.length === 0 && !loading && (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                          No requests found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  >
                    Prev
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  >
                    Next
                  </Button>
                </div>
                <span className="text-muted-foreground text-xs">
                  Showing {(items || []).length} of {total} total
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
