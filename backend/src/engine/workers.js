import { randomUUID } from "crypto";
import Request from "../models/Request.js";
import WorkflowVersion from "../models/WorkflowVersion.js";
import { evaluateRule } from "./rules.js";
import { redis } from "../db/redis.js";

export function createWorkers(engine) {
  async function activateTaskStep(inputData) {
    const { requestId, nodeId, branchGroupId, branchPath } = inputData;
    const req = await Request.findById(requestId);
    if (!req) throw new Error("Request not found");
    const wv = await WorkflowVersion.findById(req.workflowVersionId);
    const node = (wv?.nodes || []).find((n) => n.id === nodeId);
    if (!node) throw new Error("Node not found");

    const now = new Date();
    const newStep = {
      stepId: nodeId,
      assigneeUserIds: node.assigneeUserIds || [],
      status: "ACTIVE",
      startedAt: now,
      completedAt: null,
      branchGroupId: branchGroupId || null,
      branchPath: Array.isArray(branchPath) ? branchPath : [],
    };

    await Request.findByIdAndUpdate(requestId, {
      $push: {
        currentSteps: newStep,
        history: { type: "STEP_ACTIVATED", at: now, meta: { stepId: nodeId, title: node.title, branchGroupId, branchPath } },
      },
    });

    return { requestId, nodeId };
  }

  async function finalizeRequest(inputData) {
    const { requestId } = inputData;
    await Request.findByIdAndUpdate(requestId, {
      status: "COMPLETED",
      $set: { currentSteps: [] },
      $push: { history: { type: "REQUEST_COMPLETED", at: new Date(), meta: {} } },
    });
    return { requestId };
  }

  async function computeExclusiveGateway(inputData) {
    const { requestId, workflowVersionId, nodeId } = inputData;
    if (!nodeId) throw new Error("nodeId required for computeExclusiveGateway");
    const req = await Request.findById(requestId).lean();
    const wv = await WorkflowVersion.findById(workflowVersionId).lean();
    if (!req || !wv) throw new Error("Request or WorkflowVersion not found");

    const edges = (wv.edges || []).filter((e) => e.from === nodeId).sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const context = {
      serviceForm: req.serviceFormData || {},
      stepSubmissions: req.stepSubmissions || [],
      request: req,
    };

    for (const edge of edges) {
      if (edge.condition && !evaluateRule(edge.condition, context)) continue;
      inputData.selectedRoute = edge.id;
      return;
    }
    const defaultEdge = edges.find((e) => e.isDefault) || edges[0];
    inputData.selectedRoute = defaultEdge?.id || "";
  }

  async function computeInclusiveGateway(inputData) {
    const { requestId, workflowVersionId, nodeId } = inputData;
    if (!nodeId) throw new Error("nodeId required for computeInclusiveGateway");
    const req = await Request.findById(requestId).lean();
    const wv = await WorkflowVersion.findById(workflowVersionId).lean();
    if (!req || !wv) throw new Error("Request or WorkflowVersion not found");

    const edges = (wv.edges || []).filter((e) => e.from === nodeId).sort((a, b) => (b.priority || 0) - (a.priority || 0));
    const context = {
      serviceForm: req.serviceFormData || {},
      stepSubmissions: req.stepSubmissions || [],
      request: req,
    };

    const activatedEdgeIds = [];
    const branchGroupId = `bg_${randomUUID().slice(0, 8)}`;
    const mergeNodeId = inputData.mergeNodeId || `merge_${nodeId}`;

    const parentPath = inputData.branchPath || [];
    const pathToken = `GW:${nodeId}:BG:${branchGroupId}`;
    const branchPathByEdge = {};
    for (const edge of edges) {
      if (!edge.condition || evaluateRule(edge.condition, context)) {
        activatedEdgeIds.push(edge.id);
        branchPathByEdge[edge.id] = [...parentPath, pathToken];
      }
    }
    if (activatedEdgeIds.length === 0 && edges[0]) {
      activatedEdgeIds.push(edges[0].id);
      branchPathByEdge[edges[0].id] = [...parentPath, pathToken];
    }

    const expectedStepIds = [];
    const nodes = wv.nodes || [];
    const visited = new Set();
    function collectTaskIds(startId) {
      if (visited.has(startId)) return;
      visited.add(startId);
      const n = nodes.find((x) => x.id === startId);
      if (!n) return;
      if (n.type === "task") expectedStepIds.push(startId);
      if (n.type === "merge" || n.id === mergeNodeId) return;
      const out = (wv.edges || []).filter((e) => e.from === startId);
      for (const e of out) {
        if (activatedEdgeIds.includes(e.id)) collectTaskIds(e.to);
      }
    }
    for (const edge of edges) {
      if (activatedEdgeIds.includes(edge.id)) collectTaskIds(edge.to);
    }

    const activatedNextNodeIds = edges.filter((e) => activatedEdgeIds.includes(e.id)).map((e) => e.to);

    await Request.findByIdAndUpdate(requestId, {
      $push: {
        branchGroups: {
          branchGroupId,
          gatewayNodeId: nodeId,
          mergeNodeId,
          status: "ACTIVE",
          expectedStepIds: [...new Set(expectedStepIds)],
          completedStepIds: [],
        },
        history: {
          type: "INCLUSIVE_GATEWAY_ACTIVATED",
          at: new Date(),
          meta: { gatewayNodeId: nodeId, branchGroupId, activatedNextNodeIds },
        },
      },
    });

    inputData.branchGroupId = branchGroupId;
    inputData.activatedEdgeIds = activatedEdgeIds;
    inputData.branchPathByEdge = branchPathByEdge;
    inputData.mergeNodeId = mergeNodeId;

    const executionId = inputData.executionId;
    if (executionId && redis) {
      try {
        const raw = await redis.get(`workflow:${executionId}`);
        const state = raw ? JSON.parse(raw) : null;
        if (state && state.steps) {
          function setWaitEvent(steps) {
            if (!Array.isArray(steps)) return false;
            for (const s of steps) {
              if (s.id === `wait_merge_${mergeNodeId}` && s.event_name === "branch_progress:__REQUEST__:__GROUP__") {
                s.event_name = `branch_progress:${String(requestId)}:${branchGroupId}`;
                if (process.env.DEBUG_MERGE) console.debug("[merge] set wait event", { mergeNodeId, branchGroupId, requestId: String(requestId) });
                return true;
              }
              if (Array.isArray(s.true_branch) && setWaitEvent(s.true_branch)) return true;
              if (Array.isArray(s.false_branch) && setWaitEvent(s.false_branch)) return true;
              if (Array.isArray(s.parallel_steps) && setWaitEvent(s.parallel_steps)) return true;
              if (Array.isArray(s.switch_cases)) {
                for (const c of s.switch_cases) {
                  if (Array.isArray(c.switch_case_steps) && setWaitEvent(c.switch_case_steps)) return true;
                }
              }
              if (s.default_case && setWaitEvent([s.default_case])) return true;
            }
            return false;
          }
          setWaitEvent(state.steps);
          await redis.set(`workflow:${executionId}`, JSON.stringify(state), "EX", 900);
        }
      } catch (err) {
        console.warn("updateMergeWaitEvent:", err.message);
      }
    }
  }

  async function checkMergeReady(inputData) {
    const { requestId, branchGroupId } = inputData;
    if (!requestId || !branchGroupId) {
      inputData.mergeReady = true;
      return;
    }
    const req = await Request.findById(requestId).lean();
    if (!req) throw new Error("Request not found");

    const group = (req.branchGroups || []).find((g) => g.branchGroupId === branchGroupId);
    if (!group || group.status !== "ACTIVE") {
      inputData.mergeReady = true;
      return;
    }

    const expected = [...new Set(group.expectedStepIds || [])];
    const stepsInThisGroup = (req.currentSteps || []).filter((s) => s.branchGroupId === branchGroupId);
    const terminal = stepsInThisGroup.filter((s) => s.status === "COMPLETED" || s.status === "REJECTED");
    const completed = [...new Set(terminal.map((s) => s.stepId))];
    const allTerminal = expected.length === 0 || expected.every((id) => completed.includes(id));

    const now = new Date();
    await Request.findByIdAndUpdate(requestId, {
      $push: {
        history: {
          type: "MERGE_READY_CHECK",
          at: now,
          meta: { branchGroupId, expected, completed, ready: allTerminal },
        },
      },
    });

    if (allTerminal) {
      await Request.findByIdAndUpdate(requestId, {
        $set: {
          "branchGroups.$[elem].status": "MERGED",
          "branchGroups.$[elem].mergedAt": now,
        },
      }, { arrayFilters: [{ "elem.branchGroupId": branchGroupId }] });
      inputData.mergeReady = true;
    } else {
      inputData.mergeReady = false;
    }
  }

  async function noop() {
    return {};
  }

  async function conditionalActivateTaskStep(inputData) {
    const { requestId, nodeId, shouldRun, executionId, eventName } = inputData;
    if (!shouldRun) {
      if (executionId && eventName) {
        await engine.resumeWorkflow(executionId, eventName, inputData);
      }
      return { skipped: true };
    }
    return activateTaskStep(inputData);
  }

  gatewayWorkerFns.computeExclusiveGateway = computeExclusiveGateway;
  gatewayWorkerFns.computeInclusiveGateway = computeInclusiveGateway;
  gatewayWorkerFns.activateTaskStep = activateTaskStep;
  gatewayWorkerFns.checkMergeReady = checkMergeReady;

  engine.registerWorker("activateTaskStep", activateTaskStep);
  engine.registerWorker("finalizeRequest", finalizeRequest);
  engine.registerWorker("computeExclusiveGateway", computeExclusiveGateway);
  engine.registerWorker("computeInclusiveGateway", computeInclusiveGateway);
  engine.registerWorker("noop", noop);
  engine.registerWorker("conditionalActivateTaskStep", conditionalActivateTaskStep);
}

const gatewayWorkerFns = {};

export function createActivateTaskWorkers(nodeId) {
  const workerName = `activateTaskStep_${nodeId}`;
  const fn = async (inputData) => {
    inputData.nodeId = nodeId;
    inputData.branchGroupId = inputData.branchGroupId || null;
    inputData.branchPath = inputData.branchPath || [];
    const baseFn = gatewayWorkerFns.activateTaskStep;
    return baseFn(inputData);
  };
  return [workerName, fn];
}

export function createGatewayWorkers(gateway) {
  const nodeId = gateway.id;
  const baseName = gateway.type === "exclusive" ? "computeExclusiveGateway" : "computeInclusiveGateway";
  const workerName = `${baseName}_${nodeId}`;
  const baseFn = gatewayWorkerFns[baseName];
  const fn = async (inputData) => {
    inputData.nodeId = nodeId;
    if (gateway.type === "inclusive" && gateway.mergeNodeId) {
      inputData.mergeNodeId = gateway.mergeNodeId;
    }
    return baseFn(inputData);
  };
  return [workerName, fn];
}

export function createCheckMergeReadyWorkers(mergeNodeId) {
  const workerName = `checkMergeReady_${mergeNodeId}`;
  const fn = async (inputData) => gatewayWorkerFns.checkMergeReady(inputData);
  return [workerName, fn];
}

export function createConditionalActivateWorkers(engine, taskId, edgeId) {
  const workerName = `conditionalActivateTaskStep_${taskId}_${edgeId}`;
  const fn = async (inputData) => {
    const activatedEdgeIds = inputData.activatedEdgeIds || [];
    const executionId = inputData.executionId;
    const eventName = `step_action:${taskId}`;

    if (!activatedEdgeIds.includes(edgeId)) {
      if (executionId && engine) {
        await engine.resumeWorkflow(executionId, eventName, { ...inputData });
      }
      return { skipped: true };
    }

    inputData.nodeId = taskId;
    inputData.branchGroupId = inputData.branchGroupId || null;
    inputData.branchPath = (inputData.branchPathByEdge || {})[edgeId] || [];
    const baseFn = gatewayWorkerFns.activateTaskStep;
    return baseFn(inputData);
  };
  return [workerName, fn];
}
