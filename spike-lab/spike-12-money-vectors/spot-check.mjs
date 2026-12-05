// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mulberry32, shuffle } from '../lib/rng.mjs';

export const SPOT_CHECK_SEED = 20261201;
const folder = path.dirname(fileURLToPath(import.meta.url));

export function chooseVectors(vectors, count = 10) {
  const ids = vectors.map((v) => v.id).sort();
  const chosen = new Set(shuffle(mulberry32(SPOT_CHECK_SEED), ids).slice(0, count));
  return vectors.filter((v) => chosen.has(v.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
}

const cells = (list) => `| ${list.join(' | ')} |`;
function table(header, rows) {
  return [cells(header), cells(header.map(() => '---')), ...rows.map(cells)].join('\n');
}

export function renderSpotCheck(vectors) {
  const out = [
    '# Owner spot-check sheet',
    '',
    `Ten vectors chosen with the fixed seed ${SPOT_CHECK_SEED}. Amounts are whole minor units: with exponent 2, 1999 means 19.99; with exponent 0, 1999 means 1999; with exponent 3, 1999 means 1.999.`,
    '',
    'Work each vector with a calculator from its inputs and the rules in `RULES.md`, without looking at the worked steps first. Then compare with the expected values. Record the outcome in `spot-check-result.md`.',
    ''
  ];
  for (const v of chooseVectors(vectors)) {
    out.push(`## ${v.id}: ${v.description}`, '');
    out.push(`Currency ${v.currency} (exponent ${v.exponent}), rounding ${v.rounding_mode}, inclusive policy ${v.inclusive_policy ?? 'none (tax-exclusive)'}, fixed order discount ${v.order_discount_fixed_minor ?? 'none'}.`, '');
    out.push('### Inputs', '');
    out.push(table(
      ['line', 'kind', 'unit price', 'qty', 'rate bp', 'origin rate bp', 'percentage discount bp', 'free shipping'],
      v.lines.map((l) => [l.id, l.kind, l.unit_price_minor, l.qty, l.rate_bp, l.origin_rate_bp ?? '-', l.discount_pct_bp ?? '-', l.free_shipping ? 'yes' : 'no'])
    ), '');
    if (v.refund_events.length > 0) {
      out.push('Refund events (line x quantity):', '');
      v.refund_events.forEach((event, i) => {
        out.push(`- event ${i + 1}: ${Object.entries(event).map(([id, q]) => `${id} x ${q}`).join(', ')}`);
      });
      out.push('');
    }
    out.push('### Expected values', '');
    out.push(table(
      ['line', 'subtotal', 'discount', 'taxable', 'tax', 'total'],
      Object.entries(v.expected.lines).map(([id, e]) => [id, e.subtotal, e.discount, e.taxable, e.tax, e.total])
    ), '');
    const o = v.expected.order;
    out.push(table(['order subtotal', 'order discount', 'order tax', 'grand total'], [[o.subtotal, o.discount_total, o.tax_total, o.grand_total]]), '');
    if (v.expected.refunds.length > 0) {
      const rows = [];
      v.expected.refunds.forEach((event, i) => {
        for (const [id, e] of Object.entries(event.lines)) rows.push([`event ${i + 1}`, id, e.total, e.tax]);
        rows.push([`event ${i + 1}`, 'event sum', event.total, event.tax]);
      });
      out.push(table(['refund', 'line', 'total refunded', 'tax refunded'], rows), '');
    }
    out.push('### Worked steps', '');
    v.worked.forEach((step, i) => out.push(`${i + 1}. ${step}`));
    out.push('');
  }
  return `${out.join('\n')}\n`;
}

const RESULT_TEMPLATE = [
  '# Spot-check result',
  '',
  'Status: not yet recorded.',
  '',
  'To record the result, replace this file with either a single first line saying checked, no differences, followed by the date,',
  'or one line per differing vector in the form `v12: I got 4321, the sheet says 4322`.',
  ''
].join('\n');

export function writeSpotCheck(dir = folder) {
  const vectors = JSON.parse(fs.readFileSync(path.join(dir, 'vectors.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'spot-check.md'), renderSpotCheck(vectors));
  const resultPath = path.join(dir, 'spot-check-result.md');
  if (!fs.existsSync(resultPath)) fs.writeFileSync(resultPath, `${RESULT_TEMPLATE}\n`);
}

// True only when the result file holds a recorded outcome (the blank template does not count).
export function spotCheckRecorded(dir = folder) {
  try {
    const text = fs.readFileSync(path.join(dir, 'spot-check-result.md'), 'utf8');
    return /^\s*checked, no differences/im.test(text) || /^\s*v\d{2}\b/m.test(text);
  } catch {
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  writeSpotCheck();
  console.log('wrote spot-check.md');
}