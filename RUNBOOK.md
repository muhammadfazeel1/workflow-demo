# End-to-end test runbook (merge scoping)

Prerequisites: MongoDB and Redis running. Backend port 3001, frontend port 5173.

---

## 1) Start backend and frontend

**Terminal 1 – backend**
```bash
cd backend
PORT=3001 npm run dev
```
Expect: `Server running on http://localhost:3001`

**Terminal 2 – frontend**
```bash
cd frontend
npm run dev
```
Expect: Vite dev server at `http://localhost:5173` (default). If you need 5173 explicitly: `npm run dev -- --port 5173`

---

## 2) Reset and reseed data

Single call (recommended):
```bash
curl -s -X POST http://localhost:3001/seed/reset -H "Content-Type: application/json" | jq .
```

Save IDs for the next steps. Response shape: `{ serviceId, userIds: string[], exampleInputs }`. Use `userIds[0]` as OP_A, `userIds[1]` as OP_B, `userIds[2]` as MGR:
```bash
# After running reset, set from response. Example:
RESET=$(curl -s -X POST http://localhost:3001/seed/reset -H "Content-Type: application/json")
echo "$RESET" | jq .
SERVICE_ID=$(echo "$RESET" | jq -r '.serviceId')
OP_A=$(echo "$RESET" | jq -r '.userIds[0]')
OP_B=$(echo "$RESET" | jq -r '.userIds[1]')
MGR=$(echo "$RESET" | jq -r '.userIds[2]')
# Use any user as requestor, e.g. Operator A
REQUESTOR_ID=$OP_A
```

If you did not add `/seed/reset`: drop DB and seed manually:
```bash
# In mongo shell or mongosh: use your DB name (see backend .env MONGO_URI), then:
# db.requests.deleteMany({}); db.workflowversions.deleteMany({}); db.services.deleteMany({}); db.users.deleteMany({});
curl -s -X POST http://localhost:3001/seed/users -H "Content-Type: application/json" | jq .
curl -s -X POST http://localhost:3001/seed/demo-service -H "Content-Type: application/json" | jq .
# Then get serviceId and user IDs from GET /client/services and your User list.
```

---

## 3) Create requests with the three example inputs

Use `SERVICE_ID` and `REQUESTOR_ID` (e.g. `$OP_A`) from step 2.

**a) a_onlyOneBranch** (only branch A1; inside A1, exclusive goes to Task3A1)
```bash
curl -s -X POST http://localhost:3001/client/requests \
  -H "Content-Type: application/json" \
  -d "{\"serviceId\":\"$SERVICE_ID\",\"requestorId\":\"$REQUESTOR_ID\",\"serviceFormData\":{\"nationality\":\"US\",\"riskScore\":1,\"amount\":600,\"routeToA2\":1}}" | jq .
# Save requestId, e.g. REQ_A=<requestId>
```

**b) b_bothBranches** (A1 and A2 both activate)
```bash
curl -s -X POST http://localhost:3001/client/requests \
  -H "Content-Type: application/json" \
  -d "{\"serviceId\":\"$SERVICE_ID\",\"requestorId\":\"$REQUESTOR_ID\",\"serviceFormData\":{\"nationality\":\"US\",\"riskScore\":3,\"amount\":600,\"routeToA2\":1}}" | jq .
# Save requestId, e.g. REQ_B=<requestId>
```

**c) c_nestedExclusivePath2** (only A1; inside A1, exclusive goes to Task3A2)
```bash
curl -s -X POST http://localhost:3001/client/requests \
  -H "Content-Type: application/json" \
  -d "{\"serviceId\":\"$SERVICE_ID\",\"requestorId\":\"$REQUESTOR_ID\",\"serviceFormData\":{\"nationality\":\"US\",\"riskScore\":1,\"amount\":600,\"routeToA2\":2}}" | jq .
# Save requestId, e.g. REQ_C=<requestId>
```

Example after creating one request:
```bash
REQ_A=<paste-request-id-here>
```

---

## 4) Check inbox and perform task actions

**Inbox by user**
```bash
# Operator A
curl -s "http://localhost:3001/inbox/$OP_A" | jq .

# Operator B
curl -s "http://localhost:3001/inbox/$OP_B" | jq .

# Manager
curl -s "http://localhost:3001/inbox/$MGR" | jq .
```
Each returns `[{ requestId, stepId, request, step }, ...]` for ACTIVE tasks assigned to that user.

**Perform a task action** (complete a step)
```bash
# Replace REQ_ID, STEP_ID, ACTOR_ID. actionLabel must match an outgoing edge (e.g. "Proceed").
curl -s -X POST "http://localhost:3001/tasks/REQ_ID/STEP_ID/action" \
  -H "Content-Type: application/json" \
  -d '{"actorId":"ACTOR_ID","actionLabel":"Proceed","subFormData":{}}' | jq .
```
Example (Operator A completes Task1 on request REQ_A):
```bash
curl -s -X POST "http://localhost:3001/tasks/$REQ_A/Task1/action" \
  -H "Content-Type: application/json" \
  -d "{\"actorId\":\"$OP_A\",\"actionLabel\":\"Proceed\",\"subFormData\":{\"notes\":\"ok\"}}" | jq .
```

**Request summary (merge / steps)**
```bash
curl -s "http://localhost:3001/client/requests/$REQ_A" | jq .
```

**Full request + branchGroups + history (debug)**
```bash
curl -s "http://localhost:3001/debug/request/$REQ_A" | jq .
```
Check `branchGroups` (expectedStepIds, completedStepIds, status MERGED) and `history` (BRANCH_GROUP_PROGRESS, MERGE_READY_CHECK).

---

## 5) Expected outcomes per scenario

Workflow summary:
- **Task1** → **GW_A** (inclusive: amount≥500 → A1, riskScore≥2 → A2)
- **A1:** Task2A → GW_B (exclusive: routeToA2==1 → Task3A1, else Task3A2) → Merge_B → Task4A → Merge_A
- **A2:** Task2B → Task4B → Merge_A
- **Merge_A** → FinalTask → End

| Scenario              | Branches active | Path in A1 (if active) | Merge_B | Merge_A | Final status after completing all steps |
|-----------------------|-----------------|--------------------------|---------|---------|----------------------------------------|
| **a_onlyOneBranch**   | A1 only         | Task3A1                  | Yes     | Yes     | COMPLETED (one token at Merge_A)        |
| **b_bothBranches**    | A1 + A2         | Task3A1                  | Yes     | Yes     | COMPLETED (two branches merge at Merge_A) |
| **c_nestedExclusivePath2** | A1 only  | Task3A2                  | Yes     | Yes     | COMPLETED (one token at Merge_A)        |

- **a_onlyOneBranch**: After Task1 → one branchGroupId for GW_A; expectedStepIds = [Task2A, Task3A1, Task4A]. Complete Task1 → Task2A → Task3A1 → Task4A → Merge_A unblocks → FinalTask → End.
- **b_bothBranches**: Two branch groups (one per branch). Complete all tasks in A1 (Task2A, Task3A1, Task4A) and in A2 (Task2B, Task4B); Merge_A waits for both groups’ completedStepIds then continues.
- **c_nestedExclusivePath2**: Same as (a) but A1 path is Task3A2. expectedStepIds = [Task2A, Task3A2, Task4A]. Complete Task1 → Task2A → Task3A2 → Task4A → Merge_A → FinalTask → End.

---

## 6) Troubleshooting

**Merge waits forever**
- Confirm event key: merge wait must listen for `branch_progress:${requestId}:${branchGroupId}` (no mergeNodeId-only key). Check Redis key `workflow:${executionId}` and the step with id `wait_merge_Merge_A`: its `event_name` should be `branch_progress:<requestId>:<branchGroupId>`.
- Check **GET /debug/request/:id**: `branchGroups` for that request. For the group: `expectedStepIds` vs `completedStepIds`; when all expected are in completed, `status` should become MERGED and merge step runs.
- Look for `MERGE_READY_CHECK` in `history`: `meta.ready` should turn true when all expected steps are terminal.
- Ensure every completed step in that group triggers: (1) `branchGroups.$[elem].completedStepIds` updated for that `branchGroupId`, (2) `resumeWorkflow(executionId, branch_progress:${requestId}:${branchGroupId}, payload)`.

**Wrong branch activates**
- Conditions: A1 = `amount >= 500`, A2 = `riskScore >= 2`. Verify `serviceFormData` when creating the request (e.g. from seed exampleInputs).
- Check that only edges that pass the condition create task steps; non-activated branches must not create task instances (conditional workers should resume without creating a task).

**resumeWorkflow fails**
- Backend logs may show the error (e.g. “branch_progress resume: …”). Common causes:
  - Wrong executionId (request not found or engine state missing).
  - Redis down or wrong Redis URL in backend `.env`.
  - Event name mismatch: listener is `branch_progress:__REQUEST__:__GROUP__` until gateway runs; after computeInclusiveGateway it must be updated to `branch_progress:<requestId>:<branchGroupId>` (requestId and branchGroupId must be strings).
- Run with `DEBUG_MERGE=1` to see logs when setting the merge wait event and when emitting branch_progress.
