// UNTESTED DRAFT
import { int, pick, shuffle } from '../lib/rng.mjs';
import { EXPONENTS, calculateBig, refundBig, evaluateCart } from './money.mjs';

const CURRENCIES = Object.keys(EXPONENTS);
const RATES = [0, 500, 700, 825, 1000, 1900, 2000, 2100, 2500];

// Vector coverage contract: each of these categories needs at least three vectors.
export const REQUIRED_CATEGORIES = [
  'zero_decimal', 'three_decimal', 'tax_inclusive', 'tax_exclusive', 'per_line_rounding', 'discount_reduces_taxable',
  'fixed_discount_leftover', 'percentage_discount', 'partial_refund', 'multi_event_refund', 'half_even', 'keep_net',
  'keep_gross', 'taxed_shipping', 'free_shipping', 'zero_rate', 'multiple_rates', 'above_2_53'
];

function randomAmount(rng) {
  if (rng() < 0.05) {
    return (BigInt(int(rng, 1, 9)) * 10n ** BigInt(int(rng, 15, 18)) + BigInt(int(rng, 0, 999999999))).toString();
  }
  return String(int(rng, 1, 2_000_000));
}

// A random cart. A line carries at most one kind of discount, and the fixed order discount never meets a
// percentage discount on an item (the rule set adds nothing for that combination).
export function randomCart(rng, index) {
  const policy = pick(rng, [null, null, 'keep_gross', 'keep_net']);
  const currency = pick(rng, CURRENCIES);
  const count = int(rng, 1, 6);
  const hasShipping = count > 1 && rng() < 0.3;
  const discountMode = pick(rng, ['none', 'percent', 'fixed', 'free_shipping']);
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const shipping = hasShipping && i === count - 1;
    lines.push({
      id: shipping ? 'S1' : `L${i + 1}`,
      kind: shipping ? 'shipping' : 'item',
      unit_price_minor: randomAmount(rng),
      qty: shipping ? 1 : int(rng, 1, 5),
      rate_bp: pick(rng, RATES),
      origin_rate_bp: policy !== null && rng() < 0.5 ? pick(rng, RATES) : null,
      discount_pct_bp: discountMode === 'percent' && !shipping && rng() < 0.6 ? int(rng, 0, 12000) : null,
      free_shipping: discountMode === 'free_shipping' && shipping
    });
  }
  let fixed = null;
  if (discountMode === 'fixed') {
    const itemTotal = lines
      .filter((l) => l.kind === 'item')
      .reduce((sum, l) => sum + BigInt(l.unit_price_minor) * BigInt(l.qty), 0n);
    fixed = (itemTotal * BigInt(int(rng, 0, 120)) / 100n + BigInt(int(rng, 0, 5))).toString();
  }
  const remaining = new Map(lines.map((l) => [l.id, l.qty]));
  const events = [];
  const eventCount = int(rng, 1, 4);
  for (let e = 0; e < eventCount; e += 1) {
    const event = {};
    const last = e === eventCount - 1 && rng() < 0.7;
    for (const l of shuffle(rng, lines)) {
      const left = remaining.get(l.id);
      if (left === 0) continue;
      const take = last ? left : rng() < 0.6 ? int(rng, 0, left) : 0;
      if (take > 0) {
        event[l.id] = take;
        remaining.set(l.id, left - take);
      }
    }
    if (Object.keys(event).length > 0) events.push(event);
  }
  return {
    id: `p${index}`, currency, exponent: EXPONENTS[currency], rounding_mode: pick(rng, ['half_up', 'half_up', 'half_even']),
    inclusive_policy: policy, lines, order_discount_fixed_minor: fixed, refund_events: events
  };
}

// Returns the number of violated sum invariants and refund invariants for one cart.
export function checkInvariants(cart) {
  let allocation = 0;
  let refund = 0;
  const calc = calculateBig(cart);
  const sum = (key) => calc.lines.reduce((acc, l) => acc + l[key], 0n);
  if (calc.order.discount_total !== sum('discount')) allocation += 1;
  if (calc.order.tax_total !== sum('tax')) allocation += 1;
  if (calc.order.grand_total !== sum('total')) allocation += 1;
  if (calc.order.subtotal !== sum('subtotal')) allocation += 1;
  for (const l of calc.lines) {
    if (l.discount > l.subtotal || l.taxable !== l.subtotal - l.discount) allocation += 1;
  }
  if (cart.order_discount_fixed_minor !== null) {
    const itemIds = new Set(cart.lines.filter((l) => l.kind === 'item').map((l) => l.id));
    const items = calc.lines.filter((l) => itemIds.has(l.id));
    const itemTotal = items.reduce((acc, l) => acc + l.subtotal, 0n);
    const wanted = BigInt(cart.order_discount_fixed_minor) > itemTotal ? itemTotal : BigInt(cart.order_discount_fixed_minor);
    if (items.reduce((acc, l) => acc + l.discount, 0n) !== wanted) allocation += 1;
  }
  const events = refundBig(cart, cart.refund_events, calc);
  const running = new Map();
  const quantity = new Map();
  const lineById = new Map(calc.lines.map((l) => [l.id, l]));
  cart.refund_events.forEach((event, index) => {
    let eventTotal = 0n;
    for (const [id, qty] of Object.entries(event)) {
      const before = running.get(id) ?? { total: 0n, tax: 0n };
      const paid = events[index].lines[id];
      const now = { total: before.total + paid.total, tax: before.tax + paid.tax };
      running.set(id, now);
      quantity.set(id, (quantity.get(id) ?? 0) + qty);
      const line = lineById.get(id);
      if (paid.total < 0n || paid.tax < 0n || now.total > line.total || now.tax > line.tax) refund += 1;
      if (BigInt(quantity.get(id)) === line.qty && (now.total !== line.total || now.tax !== line.tax)) refund += 1;
      eventTotal += paid.total;
    }
    if (eventTotal !== events[index].total) refund += 1;
  });
  return { allocation, refund };
}

export function runProperty(rng, cases) {
  const carts = [];
  let allocation = 0;
  let refund = 0;
  for (let i = 0; i < cases; i += 1) {
    const cart = randomCart(rng, i);
    const found = checkInvariants(cart);
    allocation += found.allocation;
    refund += found.refund;
    carts.push(cart);
  }
  return { carts, allocation_sum_violations: allocation, refund_over_paid_violations: refund };
}

export { evaluateCart };