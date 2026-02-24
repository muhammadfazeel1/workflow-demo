/**
 * Shared workflow helpers: validation, getNode, getOutgoingEdges, BFS.
 * Used by both Table and Visual workflow builders.
 */

export function getNode(nodes, id) {
  return (nodes || []).find((n) => n.id === id);
}

export function getOutgoingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.from === nodeId);
}

export function getIncomingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.to === nodeId);
}

/** Incoming node IDs that are task nodes (for gateway condition stepSubForm source). */
export function getIncomingTaskNodeIds(nodes, edges, nodeId) {
  const incoming = getIncomingEdges(edges, nodeId).map((e) => e.from);
  return incoming.filter((id) => getNode(nodes, id)?.type === "task");
}

export function bfsReachableFromStart(nodes, edges, startStepId) {
  const nodeIds = new Set((nodes || []).map((n) => n.id));
  if (!startStepId || !nodeIds.has(startStepId)) return new Set();
  const visited = new Set();
  const queue = [startStepId];
  while (queue.length) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    for (const e of getOutgoingEdges(edges, id)) {
      if (nodeIds.has(e.to)) queue.push(e.to);
    }
  }
  return visited;
}

/** Check if there is a path from fromNodeId to targetNodeId (frontend mirror of backend validation). */
function pathReachesTarget(nodes, edges, fromNodeId, targetNodeId) {
  if (!fromNodeId || !targetNodeId) return false;
  const visited = new Set();
  const queue = [fromNodeId];
  while (queue.length) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    if (id === targetNodeId) return true;
    const node = getNode(nodes, id);
    if (!node) continue;
    if (node.type === "end" || node.type === "merge") continue;
    for (const e of getOutgoingEdges(edges, id)) {
      queue.push(e.to);
    }
  }
  return false;
}

/**
 * @param {{ nodes: array, edges: array, startStepId: string }}
 * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
 */
export function validateWorkflowFrontend(nodes, edges, startStepId) {
  const errors = [];
  const warnings = [];
  const nodeIds = new Set();

  if (!startStepId || !startStepId.trim()) errors.push("Start step is required");
  else if (!getNode(nodes, startStepId)) errors.push("Start step must reference an existing node");

  for (let i = 0; i < (nodes || []).length; i++) {
    const n = nodes[i];
    const id = n?.id;
    if (!id || typeof id !== "string") {
      errors.push(`Node at index ${i}: id is required`);
      continue;
    }
    if (/\s/.test(id)) errors.push(`Node "${id}": id must not contain spaces`);
    if (nodeIds.has(id)) errors.push(`Node "${id}": id must be unique`);
    nodeIds.add(id);
    if (!n.title || !String(n.title).trim()) errors.push(`Node "${id}": title is required`);
    if (n.type === "task") {
      const a = n.assigneeUserIds;
      if (!Array.isArray(a) || a.length === 0) errors.push(`Task node "${id}": at least one assignee is required`);
    }
    if (n.type === "gateway") {
      const gt = n.gatewayType;
      if (gt !== "exclusive" && gt !== "inclusive") errors.push(`Gateway "${id}": gatewayType must be exclusive or inclusive`);
      const out = getOutgoingEdges(edges, id);
      if (out.length < 2) errors.push(`Gateway "${id}": must have at least two outgoing edges`);
      if (gt === "inclusive") {
        const mergeId = n.mergeNodeId;
        if (!mergeId || !String(mergeId).trim()) errors.push(`Inclusive gateway "${id}": mergeNodeId is required`);
        else {
          const mergeNode = getNode(nodes, mergeId);
          if (!mergeNode) errors.push(`Inclusive gateway "${id}": mergeNodeId must reference an existing node`);
          else if (mergeNode.type !== "merge") errors.push(`Inclusive gateway "${id}": mergeNodeId must reference a merge node`);
          else {
            // Every outgoing branch from an inclusive gateway must eventually reach the merge node.
            for (const e of out) {
              if (!e.to) continue;
              if (!pathReachesTarget(nodes, edges, e.to, mergeId)) {
                errors.push(
                  `Inclusive gateway "${id}" branch starting at "${e.to}" does not reach merge "${mergeId}". All inclusive branches must join at the merge.`
                );
              }
            }
          }
        }
      }
      if (gt === "exclusive" && out.length >= 2) {
        const hasDefault = out.some((e) => e.isDefault);
        const allHave = out.every((e) => e.condition != null && (e.priority != null || e.priority === 0));
        if (!hasDefault && !allHave) errors.push(`Exclusive gateway "${id}": either one outgoing edge must be default or all must have condition and priority`);
      }
    }
    if (n.type === "merge") {
      const out = getOutgoingEdges(edges, id);
      if (out.length !== 1) errors.push(`Merge node "${id}": must have exactly one outgoing edge`);
    }
    if (n.type === "end") {
      const out = getOutgoingEdges(edges, id);
      if (out.length !== 0) errors.push(`End node "${id}": must have zero outgoing edges`);
    }
  }

  const edgeIds = new Set();
  const taskNodeIdSet = new Set((nodes || []).filter((n) => n.type === "task").map((n) => n.id));
  for (let i = 0; i < (edges || []).length; i++) {
    const e = edges[i];
    const id = e?.id;
    if (!id || !String(id).trim()) errors.push(`Edge at index ${i}: id is required`);
    else if (edgeIds.has(id)) errors.push(`Edge "${id}": id must be unique`);
    if (id) edgeIds.add(id);
    if (e.from && !nodeIds.has(e.from)) errors.push(`Edge "${id || i}": from must reference an existing node`);
    if (e.to && !nodeIds.has(e.to)) errors.push(`Edge "${id || i}": to must reference an existing node`);
    if (!e.label || !String(e.label).trim()) errors.push(`Edge "${id || i}": label is required`);
    const rules = e._conditionRules ?? e.condition?.all ?? e.condition?.any ?? [];
    const incomingTaskIdsForFrom = e.from ? getIncomingTaskNodeIds(nodes, edges, e.from) : [];
    for (const r of rules) {
      if (r.source === "stepSubForm") {
        if (!r.stepId || !String(r.stepId).trim()) errors.push(`Edge "${id || i}": condition rule with source stepSubForm requires stepId`);
        else if (!taskNodeIdSet.has(r.stepId)) errors.push(`Edge "${id || i}": stepId must reference an existing task node`);
        else if (e.from && !incomingTaskIdsForFrom.includes(r.stepId)) errors.push(`Edge "${id || i}": stepId must be an incoming task to this gateway (previous step)`);
      }
    }
  }

  const reachable = bfsReachableFromStart(nodes, edges, startStepId);
  const endNodes = (nodes || []).filter((n) => n.type === "end").map((n) => n.id);
  if (endNodes.length === 0) errors.push("Workflow must have at least one end node");
  else if (endNodes.every((id) => !reachable.has(id))) errors.push("At least one end node must be reachable from start");

  for (let i = 0; i < (edges || []).length; i++) {
    const e = edges[i];
    const rules = e._conditionRules ?? e.condition?.all ?? e.condition?.any ?? [];
    for (const r of rules) {
      if (r.source === "stepSubForm" && r.stepId && r.path) {
        const taskNode = (nodes || []).find((n) => n.id === r.stepId);
        const fieldNames = (taskNode?.subFormSchema?.fields || []).map((f) => f.name).filter(Boolean);
        if (fieldNames.length > 0 && !fieldNames.includes(r.path)) {
          warnings.push(`Edge "${e.id}": path "${r.path}" is not in step "${r.stepId}" subform fields (${fieldNames.join(", ")})`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function normalizeConditionForUI(condition) {
  if (!condition) return null;
  if (condition.all || condition.any) return condition;
  if (condition.source != null && condition.path != null && condition.op != null) {
    return { all: [{ ...condition }] };
  }
  return null;
}

export function normalizeConditionForSave(condition, mode, rules) {
  // For saving, the rule list is the source of truth. If there are no rules, clear condition.
  if (!rules || !rules.length) return null;
  const key = mode === "ANY" ? "any" : "all";
  const arr = rules.map((r) => {
    const leaf = { source: r.source || "serviceForm", path: r.path || "", op: r.op || "eq" };
    if (r.source === "stepSubForm" && r.stepId) leaf.stepId = r.stepId;
    if (r.op !== "exists" && r.value !== undefined && r.value !== "") {
      const v = r.value;
      leaf.value = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? Number(v) : v;
    }
    return leaf;
  });
  return { [key]: arr };
}

/**
 * Map workflow nodes/edges to React Flow nodes/edges format.
 * Position must be top-level; use stored position or index-based fallback.
 * @param {{ nodes: array, edges: array }}
 * @returns {{ rfNodes: array, rfEdges: array }}
 */
export function mapToReactFlow(nodes, edges) {
  const rfNodes = (nodes || []).map((n, index) => {
    const x = Number(n?.position?.x);
    const y = Number(n?.position?.y);
    const hasValidPosition = n.position != null && !Number.isNaN(x) && !Number.isNaN(y);
    const position = hasValidPosition
      ? { x, y }
      : { x: 100 + index * 150, y: 100 + index * 80 };
    const { position: _pos, ...rest } = n;
    return {
      id: n.id,
      type: n.type === "gateway" ? "gateway" : n.type,
      position,
      data: { label: n.title || n.id, ...rest },
    };
  });
  const rfEdges = (edges || [])
    .filter((e) => e.from && e.to)
    .map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      label: e.label,
      data: { ...e },
    }));
  return { rfNodes, rfEdges };
}

/**
 * Map React Flow nodes/edges back to workflow nodes/edges (with positions).
 * @param {{ rfNodes: array, rfEdges: array }}
 * @returns {{ nodes: array, edges: array }}
 */
export function mapFromReactFlow(rfNodes, rfEdges) {
  const nodes = (rfNodes || []).map((n) => {
    const data = n.data || {};
    const position =
      n.position && typeof n.position.x === "number"
        ? { x: n.position.x, y: typeof n.position.y === "number" ? n.position.y : 0 }
        : { x: 0, y: 0 };
    const { id: _di, ...restData } = data;
    return {
      id: n.id,
      title: data.title ?? data.label ?? n.id,
      type: n.type === "gateway" ? "gateway" : n.type,
      position,
      ...restData,
    };
  });
  const edges = (rfEdges || []).map((e) => ({
    id: e.id,
    from: e.source,
    to: e.target,
    label: e.label ?? e.data?.label ?? "Proceed",
    priority: e.data?.priority ?? 0,
    isDefault: e.data?.isDefault ?? false,
    condition: e.data?.condition ?? undefined,
    _conditionMode: e.data?._conditionMode,
    _conditionRules: e.data?._conditionRules,
  }));
  return { nodes, edges };
}
