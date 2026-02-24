# Branch Grouping + Merge Semantics - Change Summary

## Algorithm Overview

### branchGroupId Generation
- When `computeInclusiveGateway` runs, it evaluates conditions for each outgoing edge.
- Activated edges are collected. A unique `branchGroupId` is generated: `bg_<uuid8>`.
- A `branchGroups` record is created with: `branchGroupId`, `gatewayNodeId`, `mergeNodeId`, `expectedStepIds`, `status: "ACTIVE"`.
- History entry: `INCLUSIVE_GATEWAY_ACTIVATED` with `gatewayNodeId`, `branchGroupId`, `activatedNextNodeIds`.

### Merge Wait + Resume
1. After the parallel step, `checkMergeReady` runs.
2. It finds the active `branchGroup` for this `mergeNodeId`.
3. It checks if all `expectedStepIds` are COMPLETED or REJECTED in `currentSteps`.
4. If yes: sets `inputData.mergeReady = true`, marks group MERGED, continues to mergeNext.
5. If no: sets `inputData.mergeReady = false`. The decision step runs `false_branch`: [wait, checkMergeReady, decision]. We wait on `branch_progress:{mergeNodeId}`.
6. When any step with `branchGroupId` completes via POST /tasks/.../action, we emit `engine.resumeWorkflow(executionId, "branch_progress:{mergeNodeId}", payload)`.
7. On resume, we run checkMergeReady again. Loop until mergeReady.

### Nested Groups
- Each inclusive gateway creates its own `branchGroupId` (no reuse).
- A merge node merges exactly one group: the one it converges (found via `findMergeNodeForInclusive`).
- `branchPath` tracks nesting: `["GW_A:e2", "GW_B:e5"]`.

---

## File-by-File Changes

### models/Request.js
- **currentStepSchema**: Added `branchPath: [String]` (optional, for debugging).
- **branchGroupSchema** (new): `branchGroupId`, `gatewayNodeId`, `mergeNodeId`, `status`, `expectedStepIds`, `completedStepIds`.
- **requestSchema**: Added `branchGroups: [branchGroupSchema]`.

### engine/compileWorkflow.js
- **findMergeNodeForInclusive**: Finds merge node that ALL branches converge to (not just first branch).
- **buildFromNode**: Passes `parentBranchPath` for nested inclusive; inclusive branches get `branchPathToken`.
- **computeInclusiveGateway** (worker): Now receives `mergeNodeId` from gateway worker registration.
- **Inclusive parallel**: Uses `conditionalActivateTaskStep_{taskId}_{edgeId}` for first task in each branch (runs only if edge in `activatedEdgeIds`).
- **Merge flow**: After parallel: `[checkMergeReady, decision]`. `false_branch`: `[wait(branch_progress:{mergeNodeId}), checkMergeReady, decision]` (loop).
- **branchConditionalWorkers**: Collected and registered per (taskId, edgeId).
- **mergeNodeIds**: Collected for `checkMergeReady_{mergeNodeId}` worker registration.

### engine/workers.js
- **activateTaskStep**: Accepts `branchGroupId`, `branchPath` from inputData; stores on new step.
- **computeInclusiveGateway**: Generates `branchGroupId`, creates `branchGroups` record, sets `activatedEdgeIds`, `branchPathByEdge`, `expectedStepIds`, history `INCLUSIVE_GATEWAY_ACTIVATED`.
- **checkMergeReady** (new): Checks if all steps in group are terminal; sets `inputData.mergeReady`; marks group MERGED when ready.
- **createCheckMergeReadyWorkers(mergeNodeId)**: Registers `checkMergeReady_{mergeNodeId}`.
- **createConditionalActivateWorkers(engine, taskId, edgeId)**: If edge not in `activatedEdgeIds`, calls `engine.resumeWorkflow` to skip branch; else sets `branchPath` and runs `activateTaskStep`.
- **createGatewayWorkers**: For inclusive, passes `mergeNodeId` to inputData.

### engine/workflowEngine.js
- Registers `checkMergeReady_{mergeNodeId}` for each merge.
- Registers `conditionalActivateTaskStep_{taskId}_{edgeId}` for each branch’s first task.

### services/request.service.js (performTaskAction)
- After marking step COMPLETED, if `step.branchGroupId`:
  - Updates `branchGroups.$[elem].completedStepIds` with `stepId`.
  - Calls `engine.resumeWorkflow(executionId, "branch_progress:{mergeNodeId}", mergePayload)`.
- Resume payload includes `workflowVersionId`, `executionId` for workers.

### controllers/seed.controller.js
- New nested demo workflow:
  - Task1 → Inclusive GW_A (amount≥500 → A1, riskScore≥2 → A2)
  - A1: Task2A → Exclusive GW_B (routeToA2==1 → Task3A1, else → Task3A2) → Merge_B → Task4A → Merge_A
  - A2: Task2B → Task4B → Merge_A
  - Merge_A → FinalTask → End
- Form schema: added `routeToA2` (number).
- Response includes `exampleInputs` for testing.

---

## API Stability

- No breaking changes. All existing endpoints unchanged.
- `Request` documents now include optional `branchPath` on steps and `branchGroups` array.

---

## Restart Required

Restart the backend server after pulling these changes so the new workers and compile logic are loaded.
