// Legacy wrapper kept only so server.js can import initEngine().
// The new token-based WorkflowEngine does not require global initialization.

export function getEngine() {
  return null;
}

export async function initEngine() {
  // No-op for token-based engine.
  return null;
}

export async function registerWorkflowForVersion() {
  // No-op: compilation/registration is no longer required.
  return null;
}
