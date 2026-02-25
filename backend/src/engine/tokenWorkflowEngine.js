import { evaluateRule } from "./rules.js";

function getNode(nodes, id) {
  return (nodes || []).find((n) => n.id === id);
}

function getOutgoingEdges(edges, nodeId) {
  return (edges || []).filter((e) => e.from === nodeId);
}

function ensureRuntime(runtime) {
  if (!runtime || typeof runtime !== "object") {
    return { activeTokens: [], completedNodes: [], mergeState: {} };
  }
  if (!Array.isArray(runtime.activeTokens)) runtime.activeTokens = [];
  if (!Array.isArray(runtime.completedNodes)) runtime.completedNodes = [];
  if (!runtime.mergeState || typeof runtime.mergeState !== "object") runtime.mergeState = {};
  return runtime;
}

function createToken(nodeId, parentGatewayId = null) {
  return {
    id: `tok_${nodeId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    currentNodeId: nodeId,
    parentGatewayId: parentGatewayId || null,
    createdAt: new Date(),
  };
}

export class WorkflowEngine {
  constructor(workflowVersion, request) {
    this.workflow = workflowVersion;
    this.request = request;
    this.nodes = workflowVersion?.nodes || [];
    this.edges = workflowVersion?.edges || [];
    this.runtime = ensureRuntime(request.workflowRuntime);
  }

  saveRuntime() {
    this.request.workflowRuntime = this.runtime;
    if (typeof this.request.markModified === "function") {
      this.request.markModified("workflowRuntime");
    }
  }

  getContext() {
    return {
      serviceForm: this.request.serviceFormData || {},
      stepSubmissions: this.request.stepSubmissions || [],
      request: this.request,
    };
  }

  /**
   * Activate the workflow for a new request: create initial token at startStepId,
   * then process non-task nodes iteratively until waiting on tasks or end.
   */
  start() {
    const startId = this.workflow.startStepId;
    if (!startId) throw new Error("Workflow has no startStepId");
    const startNode = getNode(this.nodes, startId);
    if (!startNode) throw new Error(`Start node "${startId}" not found`);

    // Fresh runtime for new request.
    this.runtime = ensureRuntime({});
    const token = createToken(startId, null);
    this.runtime.activeTokens.push(token);
    this.request.history.push({
      type: "WORKFLOW_STARTED",
      at: new Date(),
      meta: { startStepId: startId },
    });

    this.processQueue([token.id]);
    this.saveRuntime();
  }

  /**
   * Advance a task after user action.
   * - stepId: current task node id
   * - actionLabel: normalized label chosen by user
   */
  advanceTask(stepId, actionLabel) {
    const tokensAtStep = (this.runtime.activeTokens || []).filter((t) => t.currentNodeId === stepId);
    if (!tokensAtStep.length) {
      const hasActiveSteps = (this.request.currentSteps || []).some((s) => s.status === "ACTIVE");
      const hasNoTokens = !(this.runtime.activeTokens || []).length;
      if (hasActiveSteps && hasNoTokens) {
        throw new Error(
          "No active token found. This request may have been created with an older workflow engine. Please create a new request."
        );
      }
      throw new Error(`No active token found at step "${stepId}"`);
    }

    const now = new Date();
    // For now, treat "reject" as terminal: mark REJECTED and clear tokens.
    const isReject = /reject/i.test(actionLabel || "");
    if (isReject) {
      this.request.status = "REJECTED";
      this.request.currentSteps = [];
      this.runtime.activeTokens = [];
      this.runtime.mergeState = {};
      this.request.history.push({
        type: "REQUEST_REJECTED",
        at: now,
        meta: { stepId, actionLabel },
      });
      this.saveRuntime();
      return;
    }

    const node = getNode(this.nodes, stepId);
    if (!node || node.type !== "task") {
      throw new Error(`advanceTask called for non-task node "${stepId}"`);
    }

    const outgoing = getOutgoingEdges(this.edges, stepId);
    const chosen = outgoing.find((e) => (e.label || "").trim() === (actionLabel || "").trim());
    if (!chosen) {
      throw new Error(`No outgoing edge for actionLabel '${actionLabel}' from step '${stepId}'`);
    }

    // Move every token at this task along the chosen edge.
    const queuedTokenIds = [];
    this.runtime.activeTokens = (this.runtime.activeTokens || []).map((t) => {
      if (t.currentNodeId !== stepId) return t;
      const nextNodeId = chosen.to;
      const updated = { ...t, currentNodeId: nextNodeId };
      queuedTokenIds.push(updated.id);
      return updated;
    });

    this.processQueue(queuedTokenIds);
    this.saveRuntime();
  }

  /**
   * Core iterative engine: process tokens until all are at tasks or workflow has ended.
   * No recursion; uses a simple queue of token ids.
   */
  processQueue(initialTokenIds = null) {
    const queue = Array.isArray(initialTokenIds) && initialTokenIds.length
      ? [...initialTokenIds]
      : (this.runtime.activeTokens || []).map((t) => t.id);

    let safetyCounter = 0;
    const SAFETY_LIMIT = 1000;

    while (queue.length) {
      if (safetyCounter++ > SAFETY_LIMIT) {
        throw new Error("Workflow execution exceeded safety limit; possible cycle");
      }

      const tokenId = queue.shift();
      const idx = (this.runtime.activeTokens || []).findIndex((t) => t.id === tokenId);
      if (idx === -1) continue;
      const token = this.runtime.activeTokens[idx];
      const node = getNode(this.nodes, token.currentNodeId);
      if (!node) {
        // Drop token if node missing.
        this.runtime.activeTokens.splice(idx, 1);
        continue;
      }

      if (node.type === "task") {
        this.handleTaskNode(node);
        continue;
      }
      if (node.type === "gateway" && node.gatewayType === "exclusive") {
        const nextIds = this.handleExclusiveGateway(node, token);
        queue.push(...nextIds);
        continue;
      }
      if (node.type === "gateway" && node.gatewayType === "inclusive") {
        const nextIds = this.handleInclusiveGateway(node, token);
        queue.push(...nextIds);
        continue;
      }
      if (node.type === "merge") {
        const nextId = this.handleMerge(node, token);
        if (nextId) queue.push(nextId);
        continue;
      }
      if (node.type === "end") {
        this.handleEnd(node);
        // End terminates the whole workflow.
        return;
      }

      // Unknown node type: drop token.
      this.runtime.activeTokens.splice(idx, 1);
    }
  }

  handleTaskNode(node) {
    const existing = (this.request.currentSteps || []).find((s) => s.stepId === node.id && s.status === "ACTIVE");
    if (existing) return;

    const now = new Date();
    const step = {
      stepId: node.id,
      assigneeUserIds: node.assigneeUserIds || [],
      status: "ACTIVE",
      startedAt: now,
      completedAt: null,
      branchGroupId: null,
      branchPath: [],
    };
    this.request.currentSteps.push(step);
    this.request.history.push({
      type: "STEP_ACTIVATED",
      at: now,
      meta: { stepId: node.id, title: node.title },
    });
  }

  handleExclusiveGateway(node, token) {
    const outgoing = getOutgoingEdges(this.edges, node.id).sort(
      (a, b) => (b.priority || 0) - (a.priority || 0)
    );
    if (!outgoing.length) {
      throw new Error(`Exclusive gateway "${node.id}" has no outgoing edges`);
    }

    const context = this.getContext();
    let chosen = null;
    for (const edge of outgoing) {
      if (!edge.condition || evaluateRule(edge.condition, context)) {
        chosen = edge;
        break;
      }
    }
    if (!chosen) {
      const def = outgoing.find((e) => e.isDefault);
      chosen = def || outgoing[0];
    }

    token.currentNodeId = chosen.to;
    this.request.history.push({
      type: "GATEWAY_EXCLUSIVE_CHOSEN",
      at: new Date(),
      meta: { gatewayId: node.id, edgeId: chosen.id, to: chosen.to },
    });
    return [token.id];
  }

  handleInclusiveGateway(node, token) {
    const mergeNodeId = node.mergeNodeId;
    if (!mergeNodeId) {
      throw new Error(`Inclusive gateway "${node.id}" has no mergeNodeId`);
    }
    const outgoing = getOutgoingEdges(this.edges, node.id).sort(
      (a, b) => (b.priority || 0) - (a.priority || 0)
    );
    if (!outgoing.length) {
      throw new Error(`Inclusive gateway "${node.id}" has no outgoing edges`);
    }

    const context = this.getContext();
    const selected = [];
    for (const edge of outgoing) {
      if (!edge.condition || evaluateRule(edge.condition, context)) {
        selected.push(edge);
      }
    }
    if (!selected.length) {
      throw new Error(`Inclusive gateway "${node.id}" had no matching outgoing edges`);
    }

    // Initialize merge state for this merge node.
    const mergeState = this.runtime.mergeState || {};
    const existing = mergeState[mergeNodeId] || { expected: 0, arrived: 0 };
    if (existing.expected && existing.expected !== selected.length) {
      // If already initialized and counts don't match, keep the original expected.
      mergeState[mergeNodeId] = existing;
    } else {
      mergeState[mergeNodeId] = { expected: selected.length, arrived: existing.arrived || 0 };
    }
    this.runtime.mergeState = mergeState;

    const nextTokenIds = [];
    // Reuse current token for first branch.
    const first = selected[0];
    token.currentNodeId = first.to;
    token.parentGatewayId = node.id;
    nextTokenIds.push(token.id);

    // Create new tokens for additional branches.
    for (let i = 1; i < selected.length; i++) {
      const edge = selected[i];
      const newToken = createToken(edge.to, node.id);
      this.runtime.activeTokens.push(newToken);
      nextTokenIds.push(newToken.id);
    }

    this.request.history.push({
      type: "GATEWAY_INCLUSIVE_FAN_OUT",
      at: new Date(),
      meta: {
        gatewayId: node.id,
        mergeNodeId,
        edgeIds: selected.map((e) => e.id),
        to: selected.map((e) => e.to),
      },
    });

    return nextTokenIds;
  }

  handleMerge(node, token) {
    const mergeNodeId = node.id;
    const mergeState = this.runtime.mergeState || {};
    const state = mergeState[mergeNodeId] || { expected: 1, arrived: 0 };
    state.arrived += 1;
    mergeState[mergeNodeId] = state;
    this.runtime.mergeState = mergeState;

    // Consume this token.
    this.runtime.activeTokens = (this.runtime.activeTokens || []).filter((t) => t.id !== token.id);

    this.request.history.push({
      type: "MERGE_ARRIVAL",
      at: new Date(),
      meta: {
        mergeNodeId,
        arrived: state.arrived,
        expected: state.expected,
        waiting: state.arrived < state.expected,
      },
    });

    if (state.arrived < state.expected) {
      // Still waiting for other branches to arrive at this merge.
      this.request.history.push({
        type: "MERGE_WAITING",
        at: new Date(),
        meta: {
          mergeNodeId,
          arrived: state.arrived,
          expected: state.expected,
        },
      });
      return null;
    }

    const outgoing = getOutgoingEdges(this.edges, mergeNodeId);
    if (outgoing.length !== 1) {
      throw new Error(`Merge node "${mergeNodeId}" must have exactly one outgoing edge`);
    }
    const nextNodeId = outgoing[0].to;
    const newToken = createToken(nextNodeId, null);
    this.runtime.activeTokens.push(newToken);

    this.request.history.push({
      type: "MERGE_COMPLETE",
      at: new Date(),
      meta: { mergeNodeId, nextNodeId },
    });

    return newToken.id;
  }

  handleEnd(node) {
    const now = new Date();
    this.request.status = "COMPLETED";
    this.request.currentSteps = [];
    this.runtime.activeTokens = [];
    this.runtime.mergeState = {};
    this.runtime.completedNodes = Array.from(
      new Set([...(this.runtime.completedNodes || []), node.id])
    );
    this.request.history.push({
      type: "REQUEST_COMPLETED",
      at: now,
      meta: { endNodeId: node.id },
    });
  }
}

