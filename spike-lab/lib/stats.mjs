// UNTESTED DRAFT
export function percentile(values, p) {
  if (!Array.isArray(values) || values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const raw = (p * sorted.length) / 100;
  const rank = Math.ceil(Math.round(raw * 1e9) / 1e9);
  const index = Math.min(sorted.length, Math.max(1, rank)) - 1;
  return sorted[index];
}

export function summarize(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return { count: 0, min: NaN, max: NaN, mean: NaN, p50: NaN, p95: NaN, p99: NaN };
  }
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
  }
  return {
    count: values.length,
    min,
    max,
    mean: sum / values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    p99: percentile(values, 99)
  };
}
