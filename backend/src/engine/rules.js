/**
 * Safe JSON rule evaluator - no eval(), no Function(), deterministic.
 * Supports: all, any, and leaf rules with source/path/op/value.
 */
const OPS = {
  eq: (a, b) => a === b,
  ne: (a, b) => a !== b,
  gt: (a, b) => a > b,
  gte: (a, b) => a >= b,
  lt: (a, b) => a < b,
  lte: (a, b) => a <= b,
  in: (a, b) => Array.isArray(b) && b.includes(a),
  contains: (a, b) => {
    if (typeof a === "string") return a.includes(b);
    if (Array.isArray(a)) return a.includes(b);
    return false;
  },
  exists: (a) => a !== undefined && a !== null,
};

function getByPath(obj, path) {
  if (!obj || !path) return undefined;
  const parts = String(path).split(".");
  let current = obj;
  for (const p of parts) {
    if (current == null) return undefined;
    current = current[p];
  }
  return current;
}

/**
 * Evaluate a rule against context.
 * @param {object} rule - Rule object (all/any or leaf)
 * @param {object} context - { serviceForm, stepSubmissions, request }
 * @returns {boolean}
 */
export function evaluateRule(rule, context) {
  if (!rule) return false;

  if (rule.all) {
    const arr = Array.isArray(rule.all) ? rule.all : [rule.all];
    return arr.every((r) => evaluateRule(r, context));
  }

  if (rule.any) {
    const arr = Array.isArray(rule.any) ? rule.any : [rule.any];
    return arr.some((r) => evaluateRule(r, context));
  }

  const { source, stepId, path, op, value } = rule;
  if (!source || !path || !op) return false;

  let data;
  if (source === "serviceForm") {
    data = context.serviceForm || {};
  } else if (source === "stepSubForm") {
    const subs = (context.stepSubmissions || []).filter((s) => s.stepId === stepId);
    const latest = subs[subs.length - 1];
    data = latest?.subFormData || {};
  } else if (source === "request") {
    data = context.request || {};
  } else {
    return false;
  }

  const actual = getByPath(data, path);
  const fn = OPS[op];
  if (!fn) return false;

  if (op === "exists") {
    return fn(actual);
  }
  return fn(actual, value);
}
