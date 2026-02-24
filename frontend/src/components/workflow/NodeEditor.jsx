import { useState } from "react";
import { GatewayRoutesEditor } from "./GatewayRoutesEditor.jsx";
import { Badge } from "../ui/Badge.jsx";

const SUBFORM_FIELD_TYPES = ["text", "number", "select", "boolean"];
const GATEWAY_TYPES = ["exclusive", "inclusive"];
const emptySubformField = () => ({ name: "", label: "", type: "text", required: false, options: "" });

function nodeTypeLabel(node) {
  if (!node?.type) return "";
  if (node.type === "task") return "Task";
  if (node.type === "gateway") {
    if (node.gatewayType === "inclusive") return "Inclusive Gateway";
    return "Exclusive Gateway";
  }
  if (node.type === "merge") return "Merge";
  if (node.type === "end") return "End";
  return node.type;
}

export function NodeEditor({
  node,
  nodes,
  users,
  mergeNodeIds,
  edges,
  onUpdate,
  onUpdateEdge,
  onAddRoute,
  onDeleteEdge,
  onDuplicate,
  onDelete,
  serviceFormSchema,
}) {
  const [showSubform, setShowSubform] = useState(false);
  if (!node) return null;

  const update = (field, value) => onUpdate({ ...node, [field]: value });

  const updateSubformField = (fi, key, value) => {
    const fields = [...(node.subFormSchema?.fields || [])];
    if (!fields[fi]) return;
    fields[fi] = { ...fields[fi], [key]: value };
    onUpdate({ ...node, subFormSchema: { fields } });
  };
  const addSubformField = () => {
    const fields = [...(node.subFormSchema?.fields || []), emptySubformField()];
    onUpdate({ ...node, subFormSchema: { fields } });
  };
  const removeSubformField = (fi) => {
    const fields = (node.subFormSchema?.fields || []).filter((_, i) => i !== fi);
    onUpdate({ ...node, subFormSchema: { fields } });
  };

  const handleIdChange = (e) => {
    let v = e.target.value.replace(/\s/g, "");
    update("id", v);
  };

  const isTask = node.type === "task";
  const isGateway = node.type === "gateway";
  const isMerge = node.type === "merge";

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <input
            className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm font-medium"
            value={node.title ?? ""}
            onChange={(e) => update("title", e.target.value)}
            placeholder="Node title"
          />
          <span className="mt-0.5 text-xs text-muted-foreground">
            ID: {node.id || "(new)"}
          </span>
        </div>
        <Badge
          variant={isTask ? "info" : isGateway ? "warning" : isMerge ? "secondary" : "secondary"}
          className="rounded-full px-3 py-0.5 text-[11px]"
        >
          {nodeTypeLabel(node)}
        </Badge>
      </div>

      <div className="h-px w-full bg-border" />

      <div className="flex-1 space-y-4 overflow-y-auto pr-1 text-sm">
        {/* Section 1: Basic Info */}
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Basic info</p>
          <div className="space-y-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">ID (no spaces)</label>
              <input
                value={node.id ?? ""}
                onChange={handleIdChange}
                className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
                placeholder="e.g. Task1"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Type</label>
              <input
                value={node.type ?? ""}
                readOnly
                className="mt-1 w-full rounded-md border border-input bg-muted px-2 py-1 text-sm text-muted-foreground"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Assignment (Task only) */}
        {isTask && (
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Assignment</p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Assignees</label>
              <select
                multiple
                value={(node.assigneeUserIds || []).map(String)}
                onChange={(e) =>
                  update("assigneeUserIds", Array.from(e.target.selectedOptions).map((o) => o.value))
                }
                className="mt-1 block h-24 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
              >
                {(users || []).map((u) => (
                  <option key={u._id} value={String(u._id)}>
                    {u.name}
                  </option>
                ))}
              </select>
              <div className="mt-1 flex flex-wrap gap-1">
                {(node.assigneeUserIds || []).length === 0 ? (
                  <span className="text-xs text-destructive">At least one assignee is required</span>
                ) : (
                  (users || [])
                    .filter((u) => (node.assigneeUserIds || []).map(String).includes(String(u._id)))
                    .map((u) => (
                      <span
                        key={u._id}
                        className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px]"
                      >
                        {u.name}
                      </span>
                    ))
                )}
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => setShowSubform(!showSubform)}
                className="inline-flex h-8 items-center rounded-md border border-input bg-background px-2 text-xs font-medium hover:bg-muted"
              >
                {showSubform ? "Hide" : "Edit"} subform fields
              </button>
              {showSubform && (
                <div className="space-y-2 rounded-md border border-border bg-muted/40 p-2">
                  {(node.subFormSchema?.fields || []).map((f, fi) => (
                    <div key={fi} className="flex flex-wrap items-center gap-2">
                      <input
                        value={f.name}
                        onChange={(e) => updateSubformField(fi, "name", e.target.value)}
                        placeholder="name"
                        className="h-7 w-20 rounded-md border border-input bg-background px-2 text-xs"
                      />
                      <input
                        value={f.label ?? ""}
                        onChange={(e) => updateSubformField(fi, "label", e.target.value)}
                        placeholder="label"
                        className="h-7 w-24 rounded-md border border-input bg-background px-2 text-xs"
                      />
                      <select
                        value={f.type ?? "text"}
                        onChange={(e) => updateSubformField(fi, "type", e.target.value)}
                        className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                      >
                        {SUBFORM_FIELD_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={!!f.required}
                          onChange={(e) => updateSubformField(fi, "required", e.target.checked)}
                          className="h-3 w-3"
                        />
                        Required
                      </label>
                      <input
                        value={
                          typeof f.options === "string"
                            ? f.options
                            : Array.isArray(f.options)
                            ? f.options.join(", ")
                            : ""
                        }
                        onChange={(e) => updateSubformField(fi, "options", e.target.value)}
                        placeholder="a, b, c"
                        disabled={f.type !== "select"}
                        className="h-7 w-28 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => removeSubformField(fi)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-input bg-background text-xs hover:bg-muted"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addSubformField}
                    className="inline-flex h-7 items-center rounded-md border border-dashed border-input bg-background px-2 text-xs hover:bg-muted"
                  >
                    Add field
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Section 3: Gateway configuration */}
        {isGateway && (
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Gateway configuration</p>
            <div className="space-y-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Gateway type</label>
                <input
                  value={node.gatewayType ?? "exclusive"}
                  readOnly
                  className="mt-1 w-full rounded-md border border-input bg-muted px-2 py-1 text-sm text-muted-foreground"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {node.gatewayType === "inclusive"
                  ? "Multiple paths can be taken based on conditions."
                  : "Only one path will be taken based on conditions or default edge."}
              </p>

              {node.gatewayType === "inclusive" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Merge node</label>
                  <select
                    value={node.mergeNodeId ?? ""}
                    onChange={(e) => update("mergeNodeId", e.target.value || undefined)}
                    className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="">—</option>
                    {(mergeNodeIds || []).map((mid) => (
                      <option key={mid} value={mid}>
                        {mid}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {onUpdateEdge && onAddRoute && onDeleteEdge && (
              <div className="mt-3 rounded-md border border-border bg-muted/40 p-2">
                <GatewayRoutesEditor
                  gatewayNode={node}
                  nodes={nodes}
                  edges={edges}
                  onUpdateEdge={onUpdateEdge}
                  onAddRoute={onAddRoute}
                  onDeleteRoute={onDeleteEdge}
                  serviceFormSchema={serviceFormSchema}
                />
              </div>
            )}
          </section>
        )}

        {/* Section 4: Merge info (read-only, basic) */}
        {isMerge && (
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Merge configuration</p>
            <p className="text-xs text-muted-foreground">
              This merge node collects branches from one or more gateways. Incoming branches are
              determined by the workflow graph.
            </p>
          </section>
        )}
      </div>

      {/* Footer actions */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        {onDuplicate && (
          <button
            type="button"
            onClick={() => onDuplicate(node)}
            className="inline-flex h-8 flex-1 items-center justify-center rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-muted"
          >
            Duplicate
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(node)}
            className="inline-flex h-8 flex-1 items-center justify-center rounded-md bg-destructive px-3 text-xs font-medium text-white hover:bg-destructive/90"
          >
            Delete node
          </button>
        )}
      </div>
    </div>
  );
}
