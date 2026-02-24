# Merge Progress Event Scoping (requestId + branchGroupId)

## Why scope by requestId + branchGroupId

- **Cross-request**: Event `branch_progress:Merge_A` would be shared by every request using the same workflow. Completing a step in request R1 could wake the merge in request R2. Using `branch_progress:${requestId}:${branchGroupId}` ties the event to a single request.
- **Nested groups**: One request can have multiple active merge waits (e.g. outer GW_A → Merge_A, inner GW_B → Merge_B). Event `branch_progress:Merge_A` would match the first wait step the engine finds; a completion in a child group could wake the parent’s merge. Using `branchGroupId` in the event name ties it to that group’s wait step only.
- **Correct merge**: Each merge wait is bound to one `branchGroupId`. When a step in that group becomes terminal, we emit `branch_progress:${requestId}:${branchGroupId}` so only that group’s merge check runs. Parent merge waits do not see child completions unless they share the same group (they shouldn’t).

## How it’s implemented

1. **Compile**: The merge wait step is emitted with a placeholder event name `branch_progress:__REQUEST__:__GROUP__`.
2. **Runtime**: When `computeInclusiveGateway` runs, it generates `branchGroupId`, writes the `branchGroups` entry, and updates the execution state in Redis: the step with id `wait_merge_${mergeNodeId}` gets `event_name = branch_progress:${requestId}:${branchGroupId}`.
3. **Task action**: When a step with `branchGroupId` becomes terminal, we update that group’s `completedStepIds` and call `resumeWorkflow(executionId, "branch_progress:${requestId}:${branchGroupId}", payload)`.
4. **checkMergeReady**: Uses only `requestId` and `branchGroupId` from the payload, finds that group in `branchGroups`, and checks that all `expectedStepIds` for that group are terminal (COMPLETED/REJECTED). No global currentSteps scan; completedStepIds are updated only for that branchGroupId.
