// UNTESTED DRAFT
const KINDS = new Set(['threshold', 'validity', 'informational']);
const OPS = new Set(['eq', 'lt', 'lte', 'gt', 'gte', 'record']);

function compare(op, observed, expected) {
  const numbers = typeof observed === 'number' && typeof expected === 'number';
  switch (op) {
    case 'eq':
      return observed === expected;
    case 'lt':
      return numbers && observed < expected;
    case 'lte':
      return numbers && observed <= expected;
    case 'gt':
      return numbers && observed > expected;
    case 'gte':
      return numbers && observed >= expected;
    default:
      return false;
  }
}

function hasValue(metric) {
  return metric !== null && typeof metric === 'object' && metric.value !== undefined && metric.value !== null;
}

export function evaluate(section, metrics = {}, notRun = []) {
  if (!section || !Array.isArray(section.checks)) {
    throw new TypeError('section.checks must be an array');
  }
  const metricMap = metrics ?? {};
  const notRunIds = new Set((notRun ?? []).map((entry) => entry.id));
  const checks = [];
  let anyNotRun = false;
  let anyValidityFailed = false;
  let anyThresholdFailed = false;

  for (const spec of section.checks) {
    if (!KINDS.has(spec.kind)) throw new Error(`unknown check kind for ${spec.id}`);
    if (!OPS.has(spec.op)) throw new Error(`unknown check operator for ${spec.id}`);
    const metric = Object.hasOwn(metricMap, spec.id) ? metricMap[spec.id] : undefined;
    const present = hasValue(metric);
    const observed = present ? metric.value : null;
    const expected = spec.op === 'record' || spec.value === undefined ? null : spec.value;

    if (spec.kind === 'informational' || spec.op === 'record') {
      checks.push({ id: spec.id, kind: spec.kind, op: spec.op, expected, observed, pass: true });
      continue;
    }

    if (!present || notRunIds.has(spec.id)) {
      anyNotRun = true;
      checks.push({ id: spec.id, kind: spec.kind, op: spec.op, expected, observed, pass: false });
      continue;
    }

    const pass = compare(spec.op, observed, expected);
    if (!pass) {
      if (spec.kind === 'validity') anyValidityFailed = true;
      else anyThresholdFailed = true;
    }
    checks.push({ id: spec.id, kind: spec.kind, op: spec.op, expected, observed, pass });
  }

  let mechanicalVerdict = 'PASS';
  if (anyNotRun) mechanicalVerdict = 'NOT_RUN';
  else if (anyValidityFailed) mechanicalVerdict = 'INVALID_HARNESS';
  else if (anyThresholdFailed) mechanicalVerdict = 'FAIL';

  return { checks, mechanical_verdict: mechanicalVerdict };
}
