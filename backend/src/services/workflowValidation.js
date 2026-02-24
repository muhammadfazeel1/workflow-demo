/**
 * Validate workflow nodes and edges before save.
 * Returns { valid: boolean, errors: string[] }.
 * Does not mutate input. Safe to use from POST /admin/workflows.
 */

function getNode(nodes, id) {
  return (nodes || []).find((n) => n.id === id);
}

function getOutgoingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.from === nodeId);
}

function getIncomingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.to === nodeId);
}

function bfsReachableFromStart(nodes, edges, startStepId) {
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

/**
 * Check if there is a path from fromNodeId to targetNodeId.
 * - Uses BFS with a visited set to avoid infinite loops.
 * - Stops traversal at end nodes and merge nodes.
 */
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
 * @param {object} opts - { nodes, edges, startStepId }
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateWorkflow(opts) {
  const { nodes = [], edges = [], startStepId } = opts;
  const errors = [];
  const nodeIds = new Set();
  const edgeIds = new Set();
  const taskNodeIds = new Set((nodes || []).filter((n) => n.type === "task").map((n) => n.id));

  if (!startStepId || typeof startStepId !== "string" || !startStepId.trim()) {
    errors.push("startStepId is required");
  } else {
    const startNode = getNode(nodes, startStepId);
    if (!startNode) errors.push("startStepId must reference an existing node");
  }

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

    if (!n.title || typeof n.title !== "string" || !n.title.trim()) {
      errors.push(`Node "${id}": title is required`);
    }

    if (n.type === "task") {
      const assignees = n.assigneeUserIds;
      if (!Array.isArray(assignees) || assignees.length === 0) {
        errors.push(`Task node "${id}": at least one assignee is required`);
      }
    }

    if (n.type === "gateway") {
      const gt = n.gatewayType;
      if (gt !== "exclusive" && gt !== "inclusive") {
        errors.push(`Gateway node "${id}": gatewayType must be exclusive or inclusive`);
      }
      const out = getOutgoingEdges(edges, id);
      if (out.length < 2) errors.push(`Gateway node "${id}": must have at least two outgoing edges`);
      if (gt === "exclusive" && out.length >= 2) {
        const hasDefault = out.some((e) => e.isDefault);
        const allHaveConditionAndPriority = out.every((e) => e.condition != null && (e.priority != null || e.priority === 0));
        if (!hasDefault && !allHaveConditionAndPriority) {
          errors.push(`Exclusive gateway "${id}": either one outgoing edge must be default or all must have condition and priority`);
        }
      }
      if (gt === "inclusive") {
        const mergeId = n.mergeNodeId;
        if (!mergeId || !mergeId.trim()) errors.push(`Inclusive gateway "${id}": mergeNodeId is required`);
        else {
          const mergeNode = getNode(nodes, mergeId);
          if (!mergeNode) errors.push(`Inclusive gateway "${id}": mergeNodeId must reference an existing node`);
          else if (mergeNode.type !== "merge") errors.push(`Inclusive gateway "${id}": mergeNodeId must reference a node of type "merge"`);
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

  for (let i = 0; i < (edges || []).length; i++) {
    const e = edges[i];
    const id = e?.id;
    if (!id || typeof id !== "string" || !id.trim()) {
      errors.push(`Edge at index ${i}: id is required`);
    } else {
      if (edgeIds.has(id)) errors.push(`Edge "${id}": id must be unique`);
      edgeIds.add(id);
    }
    if (!e.from || !nodeIds.has(e.from)) errors.push(`Edge "${id || i}": from must reference an existing node`);
    if (!e.to || !nodeIds.has(e.to)) errors.push(`Edge "${id || i}": to must reference an existing node`);
    if (!e.label || typeof e.label !== "string" || !e.label.trim()) errors.push(`Edge "${id || i}": label is required`);
    const ruleList = e.condition?.all ?? e.condition?.any ?? [];
    const arr = Array.isArray(ruleList) ? ruleList : [ruleList];
    const incomingTaskIdsFrom = e.from ? getIncomingEdges(edges, e.from).map((x) => x.from).filter((fromId) => getNode(nodes, fromId)?.type === "task") : [];
    for (const r of arr) {
      if (r && r.source === "stepSubForm") {
        if (!r.stepId || typeof r.stepId !== "string" || !String(r.stepId).trim()) {
          errors.push(`Edge "${id || i}": condition rule with source stepSubForm requires stepId`);
        } else if (!taskNodeIds.has(r.stepId)) {
          errors.push(`Edge "${id || i}": stepId must reference an existing task node`);
        } else if (e.from && !incomingTaskIdsFrom.includes(r.stepId)) {
          errors.push(`Edge "${id || i}": stepId must be an incoming task to this gateway (previous step)`);
        }
      }
    }
  }

  const reachable = bfsReachableFromStart(nodes, edges, startStepId);
  const endNodes = (nodes || []).filter((n) => n.type === "end").map((n) => n.id);
  const reachableEnds = endNodes.filter((id) => reachable.has(id));
  if (endNodes.length === 0) errors.push("Workflow must have at least one end node");
  else if (reachableEnds.length === 0) errors.push("At least one end node must be reachable from start (BFS)");

  return {
    valid: errors.length === 0,
    errors,
  };
}
