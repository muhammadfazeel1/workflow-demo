import { Badge } from "./ui/Badge.jsx";

const TYPE_ORDER = [
  "REQUEST_CREATED",
  "WORKFLOW_STARTED",
  "STEP_ACTIVATED",
  "STEP_COMPLETED",
  "STEP_REJECTED",
  "GATEWAY_INCLUSIVE_FAN_OUT",
  "MERGE_ARRIVAL",
  "MERGE_WAITING",
  "MERGE_COMPLETE",
  "REQUEST_COMPLETED",
  "REQUEST_REJECTED",
];

function classifyEvent(e) {
  const t = e.type;
  if (t === "REQUEST_REJECTED" || t === "STEP_REJECTED") return "rejected";
  if (t === "REQUEST_COMPLETED" || t === "STEP_COMPLETED" || t === "MERGE_COMPLETE") return "done";
  if (t === "MERGE_WAITING") return "waiting";
  if (t === "STEP_ACTIVATED" || t === "WORKFLOW_STARTED") return "active";
  return "neutral";
}

export function WorkflowProgressBar({ history = [], compact = false }) {
  if (!Array.isArray(history) || !history.length) return null;

  const ordered = [...history].sort((a, b) => {
    const ai = TYPE_ORDER.indexOf(a.type);
    const bi = TYPE_ORDER.indexOf(b.type);
    if (ai === -1 && bi === -1) return 0;
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return (
    <div className={compact ? "flex items-center gap-2 overflow-x-auto" : "flex items-center gap-4 overflow-x-auto"}>
      {ordered.map((e, idx) => {
        const kind = classifyEvent(e);
        let variant = "secondary";
        if (kind === "done") variant = "success";
        else if (kind === "active") variant = "info";
        else if (kind === "waiting") variant = "warning";
        else if (kind === "rejected") variant = "error";

        let label = e.type;
        if (e.type === "STEP_ACTIVATED" || e.type === "STEP_COMPLETED" || e.type === "STEP_REJECTED") {
          label = e.meta?.stepId ? `Step ${e.meta.stepId}` : e.type;
        } else if (e.type.startsWith("MERGE")) {
          const a = e.meta?.arrived;
          const ex = e.meta?.expected;
          label = ex ? `Merge (${a ?? 0}/${ex})` : "Merge";
        } else if (e.type === "REQUEST_COMPLETED") {
          label = "Completed";
        } else if (e.type === "REQUEST_REJECTED") {
          label = "Rejected";
        }

        const ts = e.at ? new Date(e.at).toLocaleString() : "";

        return (
          <div key={idx} className="flex items-center gap-2">
            <div className="flex flex-col items-start">
              <Badge
                variant={variant}
                className={
                  "rounded-full px-3 py-0.5 text-[11px] " +
                  (compact ? "whitespace-nowrap" : "")
                }
              >
                {label}
              </Badge>
              {!compact && ts && (
                <span className="mt-1 text-[10px] text-muted-foreground">{ts}</span>
              )}
            </div>
            {idx < ordered.length - 1 && (
              <div className="h-px w-6 bg-border flex-shrink-0" />
            )}
          </div>
        );
      })}
    </div>
  );
}

