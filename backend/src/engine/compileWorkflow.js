/**
 * Compile WorkflowVersion (nodes+edges) into @datarster/workflow-engine definition.
 * - Inclusive gateway: use node.mergeNodeId explicitly (no graph inference).
 * - Merge wait event: branch_progress:__REQUEST__:__GROUP__ (replaced at runtime with requestId:branchGroupId).
 */
function getEdgesFrom(edges, fromId) {
  return (edges || []).filter((e) => e.from === fromId).sort((a, b) => (b.priority || 0) - (a.priority || 0));
}

function getNode(nodes, id) {
  return (nodes || []).find((n) => n.id === id);
}

/** Collect task node IDs from startNodeId until we hit mergeNodeId. */
function collectTaskIdsUntilMerge(nodes, edges, startNodeId, mergeNodeId, visited = new Set()) {
  if (visited.has(startNodeId)) return [];
  visited.add(startNodeId);
  const node = getNode(nodes, startNodeId);
  if (!node) return [];
  if (node.type === "merge" || node.id === mergeNodeId) return [];
  const ids = node.type === "task" ? [node.id] : [];
  for (const e of getEdgesFrom(edges, startNodeId)) {
    ids.push(...collectTaskIdsUntilMerge(nodes, edges, e.to, mergeNodeId, visited));
  }
  return ids;
}

/**
 * Build engine steps from WorkflowVersion.
 */
export function compileWorkflow(wv) {
  const { nodes, edges, startStepId } = wv;

  function buildFromNode(nodeId, parentBranchGroupId = null, parentBranchPath = [], pathVisited = new Set()) {
    if (!nodeId) return null;
    if (pathVisited.has(nodeId)) {
      throw new Error(`Invalid workflow: cycle detected at node "${nodeId}"`);
    }
    const nextVisited = new Set(pathVisited);
    nextVisited.add(nodeId);

    const node = getNode(nodes, nodeId);
    if (!node) return null;

    if (node.type === "task") {
      const outgoing = getEdgesFrom(edges, node.id);

      let next = null;
      if (outgoing.length === 1) {
        next = buildFromNode(outgoing[0].to, parentBranchGroupId, parentBranchPath, nextVisited);
      } else if (outgoing.length > 1) {
        // For task nodes with multiple outgoing edges, branch strictly by actionLabel.
        // The performTaskAction service validates that actionLabel matches one of these labels.
        const cases = [];
        for (const edge of outgoing) {
          const branchSteps = buildFromNode(edge.to, parentBranchGroupId, parentBranchPath, new Set(nextVisited));
          cases.push({
            id: `case_${edge.id}`,
            field: "actionLabel",
            // Trim label for consistency; backend also trims actionLabel when matching.
            value: (edge.label || "").trim(),
            edge,
            steps: branchSteps ? (Array.isArray(branchSteps) ? branchSteps : [branchSteps]) : [],
          });
        }
        next = {
          type: "action_switch",
          id: `switch_task_${node.id}`,
          name: `Task action: ${node.title}`,
          node,
          cases,
        };
      }

      return {
        type: "execute_then_wait",
        id: `etw_${node.id}`,
        name: `Task: ${node.title}`,
        worker: `activateTaskStep_${node.id}`,
        event_name: `step_action:${node.id}`,
        node,
        next,
        branchGroupId: parentBranchGroupId,
        branchPath: parentBranchPath,
      };
    }

    if (node.type === "gateway" && node.gatewayType === "exclusive") {
      const outgoing = getEdgesFrom(edges, node.id);
      const cases = [];
      let defaultCase = null;
      for (const edge of outgoing) {
        const branchSteps = buildFromNode(edge.to, parentBranchGroupId, parentBranchPath, new Set(nextVisited));
        const c = {
          id: `case_${edge.id}`,
          field: "selectedRoute",
          value: edge.id,
          edge,
          steps: branchSteps ? (Array.isArray(branchSteps) ? branchSteps : [branchSteps]) : [],
        };
        if (edge.isDefault) defaultCase = c;
        else cases.push(c);
      }
      if (defaultCase) cases.push(defaultCase);
      return {
        type: "switch",
        id: `switch_${node.id}`,
        name: `Exclusive: ${node.title}`,
        node,
        cases,
      };
    }

    if (node.type === "gateway" && node.gatewayType === "inclusive") {
      const mergeNodeId = node.mergeNodeId || `merge_${node.id}`;
      const mergeNode = getNode(nodes, mergeNodeId);
      const outgoing = getEdgesFrom(edges, node.id);

      const branches = [];
      for (const edge of outgoing) {
        const branchPathToken = `GW:${node.id}:${edge.id}`;
        const branchSteps = buildFromNode(edge.to, null, [...parentBranchPath, branchPathToken], new Set(nextVisited));
        if (branchSteps) {
          const taskIds = collectTaskIdsUntilMerge(nodes, edges, edge.to, mergeNodeId);
          branches.push({ edge, steps: Array.isArray(branchSteps) ? branchSteps : [branchSteps], taskIds });
        }
      }

      return {
        type: "inclusive_parallel",
        id: `inc_${node.id}`,
        name: `Inclusive: ${node.title}`,
        node,
        mergeNodeId,
        branches,
        mergeNext: mergeNode
          ? (() => {
              const mergeOut = getEdgesFrom(edges, mergeNode.id)[0];
              return mergeOut ? buildFromNode(mergeOut.to, parentBranchGroupId, parentBranchPath, new Set(nextVisited)) : null;
            })()
          : null,
      };
    }

    if (node.type === "merge") {
      const outgoing = getEdgesFrom(edges, node.id);
      return outgoing[0] ? buildFromNode(outgoing[0].to, parentBranchGroupId, parentBranchPath, nextVisited) : null;
    }

    if (node.type === "end") {
      return { type: "task", id: `end_${node.id}`, name: "Finalize", worker: "finalizeRequest" };
    }

    return null;
  }

  function toEngineSteps(compiled) {
    if (!compiled) return [];

    if (compiled.type === "action_switch") {
      // Switch directly on inputData.actionLabel; no routing worker or default-case.
      const switchStep = {
        id: compiled.id,
        type: "switch",
        name: compiled.name,
        switch_cases: (compiled.cases || []).map((c) => ({
          id: c.id,
          field: "actionLabel",
          value: (c.value ?? "").trim(),
          switch_case_steps: c.steps.flatMap((s) => toEngineSteps(s)),
        })),
      };
      return [switchStep];
    }

    if (compiled.type === "task" && compiled.worker === "finalizeRequest") {
      return [{ id: compiled.id, type: "task", name: compiled.name, worker: compiled.worker }];
    }

    if (compiled.type === "execute_then_wait") {
      const step = {
        id: compiled.id,
        type: "execute_then_wait",
        name: compiled.name,
        worker: compiled.worker,
        event_name: compiled.event_name,
      };
      const nextSteps = compiled.next ? toEngineSteps(compiled.next) : [];
      return [step, ...nextSteps];
    }

    if (compiled.type === "switch") {
      const nodeId = compiled.node?.id || compiled.id.replace("switch_", "");
      const routeStep = {
        id: `route_${compiled.id}`,
        type: "task",
        name: `Route: ${compiled.name}`,
        worker: `computeExclusiveGateway_${nodeId}`,
      };
      const switchStep = {
        id: compiled.id,
        type: "switch",
        name: compiled.name,
        switch_cases: (compiled.cases || []).map((c) => ({
          id: c.id,
          field: "selectedRoute",
          value: c.value,
          switch_case_steps: c.steps.flatMap((s) => toEngineSteps(s)),
        })),
      };
      const hasDefault = (compiled.cases || []).some((c) => c.edge?.isDefault);
      if (hasDefault) {
        const defCase = (compiled.cases || []).find((c) => c.edge?.isDefault);
        if (defCase) {
          switchStep.default_case = defCase.steps.length > 0
            ? toEngineSteps(defCase.steps[0])[0] || { id: "def", type: "task", name: "Default", worker: "noop" }
            : { id: "def", type: "task", name: "Default", worker: "noop" };
        }
      }
      return [routeStep, switchStep];
    }

    if (compiled.type === "inclusive_parallel") {
      const nodeId = compiled.node?.id || compiled.id.replace("inc_", "");
      const mergeNodeId = compiled.mergeNodeId || `merge_${nodeId}`;

      const routeStep = {
        id: `route_${compiled.id}`,
        type: "task",
        name: `Route: ${compiled.name}`,
        worker: `computeInclusiveGateway_${nodeId}`,
      };

      const parallelBranches = (compiled.branches || []).map((b) => {
        const steps = b.steps.flatMap((s) => toEngineSteps(s));
        const firstTaskId = b.taskIds?.[0];
        const edgeId = b.edge?.id;
        if (firstTaskId && edgeId && steps[0]?.type === "execute_then_wait" && steps[0].event_name === `step_action:${firstTaskId}`) {
          steps[0] = { ...steps[0], worker: `conditionalActivateTaskStep_${firstTaskId}_${edgeId}` };
        }
        return { edge: b.edge, taskIds: b.taskIds || [], steps };
      });

      const parallelStep = {
        id: compiled.id,
        type: "parallel",
        name: compiled.name,
        parallel_steps: parallelBranches.flatMap((b) => b.steps).filter((s) => s && s.id),
        _branchMeta: parallelBranches,
      };

      if (parallelStep.parallel_steps.length === 0) {
        parallelStep.parallel_steps = [{ id: "noop", type: "task", name: "Noop", worker: "noop" }];
      }

      const mergeWaitStep = {
        id: `wait_merge_${mergeNodeId}`,
        type: "wait",
        name: `Wait merge: ${mergeNodeId}`,
        event_name: `branch_progress:__REQUEST__:__GROUP__`,
      };

      const checkMergeStep = {
        id: `check_merge_${mergeNodeId}`,
        type: "task",
        name: `Check merge: ${mergeNodeId}`,
        worker: `checkMergeReady_${mergeNodeId}`,
      };

      const mergeNextSteps = compiled.mergeNext ? toEngineSteps(compiled.mergeNext) : [];
      const decisionStep = {
        id: `decision_merge_${mergeNodeId}`,
        type: "decision",
        name: `Merge ready: ${mergeNodeId}`,
        condition: "inputData.mergeReady",
        true_branch: mergeNextSteps,
        false_branch: [],
      };
      decisionStep.false_branch = [mergeWaitStep, checkMergeStep, decisionStep];

      return [routeStep, parallelStep, checkMergeStep, decisionStep];
    }

    return [];
  }

  const root = buildFromNode(startStepId);
  if (!root) throw new Error("Invalid workflow: could not build from startStepId");

  const steps = toEngineSteps(root);
  if (steps.length === 0) throw new Error("Invalid workflow: no steps produced");

  const taskNodeIds = [];
  const gatewayNodeIds = [];
  const mergeNodeIds = [];

  function collectTaskNodes(c) {
    if (!c) return;
    if (c.type === "execute_then_wait" && c.node) taskNodeIds.push(c.node.id);
    if (c.next) collectTaskNodes(c.next);
    (c.cases || []).forEach((k) => k.steps?.forEach(collectTaskNodes));
    (c.branches || []).forEach((b) => (b.steps || []).forEach((s) => collectTaskNodes(Array.isArray(s) ? s[0] : s)));
    if (c.mergeNext) collectTaskNodes(c.mergeNext);
  }
  collectTaskNodes(root);

  function collectGateways(c) {
    if (!c) return;
    if (c.type === "switch" && c.node) gatewayNodeIds.push({ id: c.node.id, type: "exclusive" });
    if (c.type === "inclusive_parallel" && c.node) {
      gatewayNodeIds.push({ id: c.node.id, type: "inclusive", mergeNodeId: c.mergeNodeId });
      if (c.mergeNodeId) mergeNodeIds.push({ mergeNodeId: c.mergeNodeId, gatewayNodeId: c.node.id });
    }
    if (c.next) collectGateways(c.next);
    (c.cases || []).forEach((k) => k.steps?.forEach(collectGateways));
    (c.branches || []).forEach((b) => (b.steps || []).forEach((s) => collectGateways(Array.isArray(s) ? s[0] : s)));
    if (c.mergeNext) collectGateways(c.mergeNext);
  }
  collectGateways(root);

  const branchConditionalWorkers = [];
  function collectConditionalWorkers(c) {
    if (!c) return;
    if (c.type === "inclusive_parallel" && c.branches) {
      for (const b of c.branches) {
        const firstTaskId = b.taskIds?.[0];
        const edgeId = b.edge?.id;
        if (firstTaskId && edgeId) branchConditionalWorkers.push({ taskId: firstTaskId, edgeId });
      }
    }
    if (c.next) collectConditionalWorkers(c.next);
    (c.cases || []).forEach((k) => k.steps?.forEach(collectConditionalWorkers));
    (c.branches || []).forEach((b) => (b.steps || []).forEach((s) => collectConditionalWorkers(Array.isArray(s) ? s[0] : s)));
    if (c.mergeNext) collectConditionalWorkers(c.mergeNext);
  }
  collectConditionalWorkers(root);

  return { name: `Workflow v${wv.versionNumber}`, steps, gatewayNodeIds, taskNodeIds, mergeNodeIds, branchConditionalWorkers };
}
