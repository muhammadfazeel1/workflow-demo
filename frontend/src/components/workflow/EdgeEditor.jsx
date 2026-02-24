import { useState } from "react";
import { Badge } from "../ui/Badge.jsx";

const CONDITION_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "contains", "exists"];
const CONDITION_SOURCES = ["serviceForm", "stepSubForm"];
const CONDITION_MODES = ["ALL", "ANY"];
const CUSTOM_PATH_VALUE = "__custom__";
const emptyRule = () => ({ source: "serviceForm", path: "", op: "eq", value: "" });

function getNode(nodes, id) {
  return (nodes || []).find((n) => n.id === id);
}

export function EdgeEditor({
  edge,
  edges,
  nodes,
  fromNode,
  serviceFormSchema,
  taskNodeIds,
  incomingTaskNodeIds,
  onUpdate,
  onDelete,
}) {
  const [showCondition, setShowCondition] = useState(!!(edge?.condition || edge?._conditionRules?.length));

  if (!edge) return null;

  const mode = edge._conditionMode ?? (edge.condition?.any ? "ANY" : "ALL");
  const rules = edge._conditionRules ?? edge.condition?.all ?? edge.condition?.any ?? [];
  const ruleList = Array.isArray(rules) ? rules : [rules];
  const serviceFormFieldNames = (serviceFormSchema?.fields || []).map((f) => f.name).filter(Boolean);
  const isExclusive = fromNode?.type === "gateway" && fromNode?.gatewayType === "exclusive";
  const stepSubFormTaskIds = incomingTaskNodeIds != null ? incomingTaskNodeIds : (taskNodeIds || []);

  const setConditionUI = (modeVal, rulesVal) => {
    onUpdate({ ...edge, _conditionMode: modeVal, _conditionRules: rulesVal });
  };
  const updateRule = (ri, field, value) => {
    const next = [...ruleList];
    next[ri] = { ...next[ri], [field]: value };
    setConditionUI(mode, next);
  };
  const addRule = () => setConditionUI(mode, [...ruleList, emptyRule()]);
  const removeRule = (ri) => setConditionUI(mode, ruleList.filter((_, i) => i !== ri));

  const hasRules = ruleList.length > 0;

  return (
    <div className="flex h-full flex-col gap-3 text-sm">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase text-muted-foreground">Connection</span>
          <span className="text-sm font-medium truncate">{edge.id}</span>
        </div>
        <Badge variant="secondary" className="rounded-full px-3 py-0.5 text-[11px]">
          Connection
        </Badge>
      </div>

      <div className="h-px w-full bg-border" />

      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        {/* Section 1: From / To */}
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Endpoints</p>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">From</p>
            <div className="rounded-md border border-input bg-muted px-2 py-1 text-sm">
              {edge.from}
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">To</p>
            <div className="rounded-md border border-input bg-muted px-2 py-1 text-sm">
              {edge.to}
            </div>
          </div>
        </section>

        {/* Section 2: Action name */}
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Action</p>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Action label</label>
            <input
              value={edge.label ?? ""}
              onChange={(e) => onUpdate({ ...edge, label: e.target.value })}
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
              placeholder="Proceed"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Priority</label>
            <input
              type="number"
              value={edge.priority ?? 0}
              onChange={(e) => onUpdate({ ...edge, priority: Number(e.target.value) || 0 })}
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
            />
          </div>
          {isExclusive && (
            <div className="mt-1 flex items-center gap-2">
              <input
                id={`edge-${edge.id}-default`}
                type="checkbox"
                checked={!!edge.isDefault}
                onChange={(e) => onUpdate({ ...edge, isDefault: e.target.checked })}
                className="h-3 w-3"
              />
              <label
                htmlFor={`edge-${edge.id}-default`}
                className="text-xs text-muted-foreground"
              >
                Default edge (only one per exclusive gateway)
              </label>
            </div>
          )}
        </section>

        {/* Section 3: Condition */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Condition</p>
            <button
              type="button"
              onClick={() => setShowCondition(!showCondition)}
              className="text-xs font-medium text-primary hover:underline"
            >
              {showCondition ? "Hide" : "Edit"} rules
            </button>
          </div>

          {!hasRules && !showCondition && (
            <Badge variant="secondary" className="rounded-full px-3 py-0.5 text-[11px]">
              Always true
            </Badge>
          )}

          {showCondition && (
            <div className="space-y-2 rounded-md border border-border bg-muted/40 p-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Match type:</span>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={mode === "ALL"}
                      onChange={() => setConditionUI("ALL", ruleList)}
                      className="h-3 w-3"
                    />
                    ALL (AND)
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={mode === "ANY"}
                      onChange={() => setConditionUI("ANY", ruleList)}
                      className="h-3 w-3"
                    />
                    ANY (OR)
                  </label>
                </div>
              </div>

              <div className="space-y-1 text-xs text-muted-foreground">
                {ruleList.length > 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-background px-2 py-1">
                    {mode === "ALL" ? "IF all of these are true:" : "IF any of these are true:"}
                  </div>
                ) : (
                  <p>No conditions defined. Edge will always be taken (unless another exclusive edge is default).</p>
                )}
              </div>

              <div className="space-y-2">
                {ruleList.map((r, ri) => (
                  <div
                    key={ri}
                    className="flex flex-wrap items-center gap-2 rounded-md bg-background px-2 py-1"
                  >
                    {/* Field source */}
                    <select
                      value={r.source}
                      onChange={(e) => updateRule(ri, "source", e.target.value)}
                      className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                    >
                      {CONDITION_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    {/* Step for stepSubForm */}
                    {r.source === "stepSubForm" && (
                      <select
                        value={r.stepId ?? ""}
                        onChange={(e) => updateRule(ri, "stepId", e.target.value || undefined)}
                        className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                      >
                        <option value="">— step —</option>
                        {stepSubFormTaskIds.map((tid) => (
                          <option key={tid} value={tid}>
                            {tid}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Field path */}
                    {r.source === "serviceForm" && (
                      <select
                        value={serviceFormFieldNames.includes(r.path) ? r.path : CUSTOM_PATH_VALUE}
                        onChange={(e) =>
                          updateRule(ri, "path", e.target.value === CUSTOM_PATH_VALUE ? "" : e.target.value)
                        }
                        className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                      >
                        <option value="">— field —</option>
                        {serviceFormFieldNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                        <option value={CUSTOM_PATH_VALUE}>Other</option>
                      </select>
                    )}
                    {(r.source !== "serviceForm" || !serviceFormFieldNames.includes(r.path)) && (
                      <input
                        placeholder="path"
                        value={r.path ?? ""}
                        onChange={(e) => updateRule(ri, "path", e.target.value)}
                        className="h-7 w-24 rounded-md border border-input bg-background px-2 text-xs"
                      />
                    )}

                    {/* Operator */}
                    <select
                      value={r.op}
                      onChange={(e) => updateRule(ri, "op", e.target.value)}
                      className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                    >
                      {CONDITION_OPS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>

                    {/* Value */}
                    {r.op !== "exists" && (
                      <input
                        placeholder="value"
                        value={r.value ?? ""}
                        onChange={(e) => updateRule(ri, "value", e.target.value)}
                        className="h-7 w-20 rounded-md border border-input bg-background px-2 text-xs"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => removeRule(ri)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-input bg-background text-xs hover:bg-muted"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addRule}
                className="inline-flex h-7 items-center rounded-md border border-dashed border-input bg-background px-2 text-xs hover:bg-muted"
              >
                Add condition
              </button>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      ...edge,
                      condition: null,
                      _conditionMode: undefined,
                      _conditionRules: undefined,
                    })
                  }
                  className="text-xs text-muted-foreground hover:underline"
                >
                  Clear conditions
                </button>
                {isExclusive && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...edge,
                        isDefault: true,
                        condition: null,
                        _conditionMode: undefined,
                        _conditionRules: undefined,
                      })
                    }
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    Set as default edge
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      {onDelete && (
        <div className="mt-3 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => onDelete(edge)}
            className="inline-flex h-8 w-full items-center justify-center rounded-md bg-destructive px-3 text-xs font-medium text-white hover:bg-destructive/90"
          >
            Delete connection
          </button>
        </div>
      )}
    </div>
  );
}
