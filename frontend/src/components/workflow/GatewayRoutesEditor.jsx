/**
 * Gateway Routes editor: edit outgoing edges from a gateway (label, to, priority, default, condition).
 * Condition builder allows only serviceForm + stepSubForm from previous (incoming) task nodes.
 * Routes are always derived from edges each render - no local cache.
 */
import { useMemo } from "react";
import { getNode, getIncomingTaskNodeIds } from "../../lib/workflowHelpers.js";

const CONDITION_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "contains", "exists"];
const CONDITION_SOURCES = ["serviceForm", "stepSubForm"];
const CONDITION_MODES = ["ALL", "ANY"];
const CUSTOM_PATH_VALUE = "__custom__";
const emptyRule = () => ({ source: "serviceForm", path: "", op: "eq", value: "" });

function ConditionBuilderForRoute({ edge, edges, nodes, gatewayId, serviceFormSchema, onUpdate }) {
  // Read condition from edge (workflow format has condition at top level; fallback to edge.data for RF format)
  // Do NOT write normalizeConditionForUI back to edges - use only for display if needed
  const condition = edge.condition ?? edge.data?.condition;
  const mode = edge._conditionMode ?? edge.data?._conditionMode ?? (condition?.any ? "ANY" : "ALL");
  const rules = edge._conditionRules ?? edge.data?._conditionRules ?? condition?.all ?? condition?.any ?? [];
  const ruleList = Array.isArray(rules) ? rules : [rules];
  const serviceFormFieldNames = (serviceFormSchema?.fields || []).map((f) => f.name).filter(Boolean);
  const incomingTaskIds = getIncomingTaskNodeIds(nodes, edges, gatewayId);
  const incomingTasks = incomingTaskIds.map((id) => getNode(nodes, id)).filter(Boolean);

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

  return (
    <div style={{ marginTop: 6, padding: 6, background: "#f0f4f8", borderRadius: 4, fontSize: "0.85rem" }}>
      <div style={{ marginBottom: 4 }}>
        <label>Condition mode: </label>
        <select value={mode} onChange={(e) => setConditionUI(e.target.value, ruleList)}>
          {CONDITION_MODES.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>
      {incomingTasks.length === 0 && ruleList.some((r) => r.source === "stepSubForm") && (
        <p style={{ color: "#c00", margin: "4px 0", fontSize: "0.8rem" }}>Connect a task before configuring step-subform conditions.</p>
      )}
      {ruleList.map((r, ri) => (
        <div key={ri} style={{ marginTop: 4, display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          <select
            value={r.source}
            onChange={(e) => {
              const val = e.target.value;
              const next = [...ruleList];
              next[ri] = { ...next[ri], source: val, ...(val === "stepSubForm" && incomingTasks.length === 1 ? { stepId: incomingTasks[0].id } : {}) };
              setConditionUI(mode, next);
            }}
          >
            {CONDITION_SOURCES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          {r.source === "stepSubForm" && (
            <>
              {incomingTasks.length === 0 && (
                <span style={{ color: "#c00", fontSize: "0.8rem" }}>No incoming tasks</span>
              )}
              {incomingTasks.length === 1 && (
                <span style={{ color: "#555" }}>({incomingTasks[0].id})</span>
              )}
              {incomingTasks.length > 1 && (
                <select value={r.stepId ?? ""} onChange={(e) => updateRule(ri, "stepId", e.target.value || undefined)}>
                  <option value="">— source step —</option>
                  {incomingTasks.map((t) => (
                    <option key={t.id} value={t.id}>{t.id} {t.title ? `- ${t.title}` : ""}</option>
                  ))}
                </select>
              )}
              {incomingTasks.length >= 1 && (() => {
                const stepId = r.stepId || (incomingTasks.length === 1 ? incomingTasks[0].id : "");
                if (!stepId) return null;
                const taskNode = getNode(nodes, stepId);
                const fieldNames = (taskNode?.subFormSchema?.fields || []).map((f) => f.name).filter(Boolean);
                return (
                  <select value={(fieldNames.includes(r.path) ? r.path : "") || ""} onChange={(e) => updateRule(ri, "path", e.target.value)}>
                    <option value="">— field —</option>
                    {fieldNames.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                );
              })()}
            </>
          )}
          {r.source === "serviceForm" && (
            <>
              <select value={serviceFormFieldNames.includes(r.path) ? r.path : CUSTOM_PATH_VALUE} onChange={(e) => updateRule(ri, "path", e.target.value === CUSTOM_PATH_VALUE ? "" : e.target.value)}>
                <option value="">—</option>
                {serviceFormFieldNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
                <option value={CUSTOM_PATH_VALUE}>Other</option>
              </select>
              {(r.path === "" || !serviceFormFieldNames.includes(r.path)) && r.path !== CUSTOM_PATH_VALUE && (
                <input placeholder="path" value={r.path ?? ""} onChange={(e) => updateRule(ri, "path", e.target.value)} size={8} />
              )}
            </>
          )}
          {(r.source !== "serviceForm" || serviceFormFieldNames.includes(r.path) || r.path) && (
            <>
              <select value={r.op} onChange={(e) => updateRule(ri, "op", e.target.value)}>
                {CONDITION_OPS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              {r.op !== "exists" && (
                <input placeholder="value" value={r.value ?? ""} onChange={(e) => updateRule(ri, "value", e.target.value)} size={6} />
              )}
            </>
          )}
          <button type="button" onClick={() => removeRule(ri)}>×</button>
        </div>
      ))}
      <button type="button" onClick={addRule} style={{ marginTop: 4 }}>Add rule</button>
    </div>
  );
}

const labelStyle = { display: "block", fontSize: "0.75rem", fontWeight: 600, color: "#555", marginBottom: 4 };
const inputStyle = { width: "100%", padding: "6px 8px", border: "1px solid #ccc", borderRadius: 4, background: "#fff", boxSizing: "border-box" };

export function GatewayRoutesEditor({ gatewayNode, nodes, edges, onUpdateEdge, onAddRoute, onDeleteRoute, serviceFormSchema }) {
  const gatewayId = gatewayNode?.id;
  if (!gatewayId) return null;

  // Derive routes from edges each render - never use stale local state
  const outgoing = useMemo(
    () => (edges || []).filter((e) => (e.from ?? e.source) === gatewayId),
    [edges, gatewayId]
  );

  if (process.env.NODE_ENV !== "production") {
    console.log("GatewayRoutesEditor: gatewayId", gatewayId, "outgoing", outgoing, "conditions:", outgoing.map((e) => ({ id: e.id, condition: e.condition ?? e.data?.condition })));
  }
  const targetNodeIds = (nodes || []).map((n) => n.id).filter((id) => id !== gatewayId);

  const updateEdge = (updated) => {
    onUpdateEdge(updated);
  };

  const addOneRoute = () => {
    const newId = `e_${gatewayId}_${Date.now()}`;
    onAddRoute({
      id: newId,
      from: gatewayId,
      to: "",
      label: "Route",
      priority: outgoing.length,
      isDefault: false,
      condition: undefined,
    });
  };

  const addTwoRoutes = () => {
    const ts = Date.now();
    onAddRoute({ id: `e_${gatewayId}_${ts}_1`, from: gatewayId, to: "", label: "Route 1", priority: 0, isDefault: false });
    onAddRoute({ id: `e_${gatewayId}_${ts}_2`, from: gatewayId, to: "", label: "Route 2", priority: 1, isDefault: false });
  };

  return (
    <div style={{ marginTop: "1rem", paddingTop: "0.75rem", borderTop: "1px solid #ddd" }}>
      <strong style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.9rem" }}>Gateway Routes</strong>
      {outgoing.length < 2 && (
        <p style={{ color: "#c00", fontSize: "0.8rem", marginBottom: 8 }}>Gateway must have at least 2 outgoing routes. Add routes below.</p>
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button type="button" onClick={addOneRoute} style={{ padding: "4px 10px", fontSize: "0.85rem" }}>Add route</button>
        <button type="button" onClick={addTwoRoutes} style={{ padding: "4px 10px", fontSize: "0.85rem" }}>Add 2 routes</button>
      </div>
      {outgoing.map((edge) => (
        <div key={edge.id} style={{ marginBottom: 12, padding: 8, border: "1px solid #ccc", borderRadius: 6, background: "#fff" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center", marginBottom: 6 }}>
            <div>
              <label style={labelStyle}>Label</label>
              <input
                value={edge.label ?? ""}
                onChange={(e) => updateEdge({ ...edge, label: e.target.value })}
                style={inputStyle}
                placeholder="Route"
              />
            </div>
            <div>
              <label style={labelStyle}>To node</label>
              <select
                value={edge.to ?? ""}
                onChange={(e) => updateEdge({ ...edge, to: e.target.value })}
                style={inputStyle}
              >
                <option value="">— Select —</option>
                {targetNodeIds.map((id) => (
                  <option key={id} value={id}>{id}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={() => onDeleteRoute(edge)} style={{ color: "#c00", fontSize: "0.85rem" }}>Delete route</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 6 }}>
            <div>
              <label style={labelStyle}>Priority</label>
              <input
                type="number"
                value={edge.priority ?? 0}
                onChange={(e) => updateEdge({ ...edge, priority: Number(e.target.value) || 0 })}
                style={{ ...inputStyle, width: 72 }}
              />
            </div>
            {gatewayNode?.gatewayType === "exclusive" && (
              <label style={{ display: "flex", alignItems: "center", marginTop: 20 }}>
                <input
                  type="checkbox"
                  checked={!!edge.isDefault}
                  onChange={(e) => updateEdge({ ...edge, isDefault: !!e.target.checked })}
                />
                <span style={{ marginLeft: 6 }}>Default route</span>
              </label>
            )}
          </div>
          <div>
            <strong style={{ fontSize: "0.8rem" }}>Condition</strong>
            <ConditionBuilderForRoute
              edge={edge}
              edges={edges}
              nodes={nodes}
              gatewayId={gatewayId}
              serviceFormSchema={serviceFormSchema}
              onUpdate={updateEdge}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
