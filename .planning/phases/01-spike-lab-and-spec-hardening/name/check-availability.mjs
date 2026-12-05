// UNTESTED DRAFT: created by Cursor from the plan, then run and fixed minimally.
// Name availability check. INDICATIVE ONLY, NOT A TRADEMARK SEARCH.
// Node built-ins only. Sequential requests, one second apart, generic User-Agent, no personal data, no secrets.
//
// Usage (from the name folder):
//   node check-availability.mjs --out AVAILABILITY.md          # all 15 candidates
//   node check-availability.mjs --names alpha,beta             # a subset, printed to stdout
//   node check-availability.mjs --candidates other.json --out result.md
//
// Cell values: free | taken | unknown (reason) | not run (reason).
// A network failure or timeout is "not run" and is never shown as free.

import { readFile, writeFile } from 'node:fs/promises';
import { resolveNs as dnsResolveNs } from 'node:dns/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const UA = 'availability-check';
const NAME_RE = /^[a-z0-9-]{2,40}$/;
const TLDS = ['dev', 'com', 'io', 'org'];
const SCORE_KEYS = ['npm', 'github', 'dev', 'com'];

export const COLUMNS = [
  ['npm', 'npm package'],
  ['npmScope', 'npm @scope/cli (indicative)'],
  ['github', 'GitHub user or org'],
  ['dev', '.dev'],
  ['com', '.com'],
  ['io', '.io'],
  ['org', '.org'],
  ['pypi', 'PyPI'],
  ['crates', 'crates.io'],
];

export function classifyHttp(status) {
  if (status === 404) return { state: 'free' };
  if (status === 200) return { state: 'taken' };
  if (status === 403 || status === 429) return { state: 'unknown', reason: 'rate limited' };
  return { state: 'unknown', reason: `HTTP ${status}` };
}

export function makeContext(overrides = {}) {
  const ctx = {
    fetch: globalThis.fetch,
    resolveNs: dnsResolveNs,
    sleep: delay,
    now: () => Date.now(),
    delayMs: 1000,
    timeoutMs: 15000,
    maxRetries: 1,
    maxWaitMs: 30000,
    ...overrides,
  };
  let last = 0;
  ctx.throttle = async () => {
    const wait = last + ctx.delayMs - ctx.now();
    if (wait > 0) await ctx.sleep(wait);
    last = ctx.now();
  };
  return ctx;
}

function retryAfterMs(res, nowMs) {
  const h = (k) => res.headers?.get?.(k) ?? null;
  const ra = h('retry-after');
  if (ra !== null && ra !== '') {
    const secs = Number(ra);
    if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
    const when = Date.parse(ra);
    if (!Number.isNaN(when)) return Math.max(0, when - nowMs);
  }
  if (h('x-ratelimit-remaining') === '0') {
    const reset = Number(h('x-ratelimit-reset'));
    if (Number.isFinite(reset) && reset > 0) return Math.max(0, reset * 1000 - nowMs);
  }
  return null;
}

function networkReason(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'network error (timeout)';
  const code = err?.cause?.code || err?.code || 'fetch failed';
  return `network error (${code})`;
}

export async function httpCheck(url, ctx, headers = {}) {
  const doFetch = ctx.fetch;
  for (let attempt = 0; attempt <= ctx.maxRetries; attempt++) {
    await ctx.throttle();
    let res;
    try {
      res = await doFetch(url, {
        headers: { 'user-agent': UA, ...headers },
        redirect: 'follow',
        signal: AbortSignal.timeout(ctx.timeoutMs),
      });
    } catch (err) {
      return { state: 'not run', reason: networkReason(err) };
    }
    try {
      await res.body?.cancel?.();
    } catch {
      // the body is not needed
    }
    const cell = classifyHttp(res.status);
    if (cell.reason === 'rate limited' && attempt < ctx.maxRetries) {
      const wait = retryAfterMs(res, ctx.now());
      if (wait !== null && wait <= ctx.maxWaitMs) {
        await ctx.sleep(wait);
        continue;
      }
    }
    return cell;
  }
  return { state: 'not run', reason: 'no result' };
}

async function domainCell(domain, ctx) {
  const rdap = await httpCheck(`https://rdap.org/domain/${domain}`, ctx, { accept: 'application/rdap+json' });
  let ns = 'none';
  try {
    const records = await ctx.resolveNs(domain);
    ns = Array.isArray(records) && records.length > 0 ? 'yes' : 'none';
  } catch (err) {
    ns = err?.code === 'ENOTFOUND' || err?.code === 'ENODATA' ? 'none' : 'error';
  }
  if (rdap.state === 'taken') return rdap;
  if (rdap.state === 'free') {
    if (ns === 'yes') {
      return { state: 'unknown', reason: 'conflict: name servers answer but RDAP shows no record' };
    }
    if (ns === 'error') return { state: 'free', reason: 'DNS lookup not run' };
    return rdap;
  }
  if (ns === 'yes') return { state: 'taken', reason: 'name servers answer; RDAP unavailable' };
  return rdap;
}

export async function checkCandidate(name, ctx) {
  if (!NAME_RE.test(name)) throw new Error(`invalid candidate name: ${name}`);
  const cells = {};
  cells.npm = await httpCheck(`https://registry.npmjs.org/${name}`, ctx);
  cells.npmScope = await httpCheck(`https://registry.npmjs.org/@${name}%2Fcli`, ctx);
  cells.github = await httpCheck(`https://api.github.com/users/${name}`, ctx, {
    accept: 'application/vnd.github+json',
  });
  for (const tld of TLDS) cells[tld] = await domainCell(`${name}.${tld}`, ctx);
  cells.pypi = await httpCheck(`https://pypi.org/pypi/${name}/json`, ctx);
  cells.crates = await httpCheck(`https://crates.io/api/v1/crates/${name}`, ctx);
  return { name, cells };
}

export function scoreShortlist(results, proposed) {
  const scored = results
    .filter((r) => r.name !== proposed)
    .map((r, index) => ({
      name: r.name,
      index,
      score: SCORE_KEYS.filter((k) => r.cells[k]?.state === 'free').length,
    }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, 5);
}

function cellText(cell) {
  if (!cell) return 'not run';
  const text = cell.reason ? `${cell.state} (${cell.reason})` : cell.state;
  return text.replaceAll('|', '/');
}

export function renderAvailability({ results, proposed, shortlist, runAt, subset = false }) {
  const out = [];
  const mine = results.find((r) => r.name === proposed) ?? results[0];
  out.push('# Name availability');
  out.push('');
  out.push(`Run: ${runAt} (UTC)`);
  out.push('');
  out.push(
    'Indicative only, not a trademark search. A free cell means the public lookup returned "not found" at the time of the run; ' +
      'it does not mean the name is safe to use or can be registered. The `@scope/cli` cell is indicative because scope ownership ' +
      'cannot be proven without registering. A network failure or timeout is shown as `not run` and is never shown as free.',
  );
  out.push('');
  out.push(`## ${subset ? 'Result for' : 'Proposed name:'} ${mine.name}`);
  out.push('');
  const taken = [];
  for (const [key, label] of COLUMNS) {
    const cell = mine.cells[key];
    out.push(`- ${label}: ${cellText(cell)}`);
    if (cell?.state === 'taken') taken.push(label);
  }
  out.push('');
  if (taken.length > 0) {
    out.push(`TAKEN: ${taken.join(', ')}. Say so in the name decision.`);
  } else {
    out.push('No cell is taken for this name. Cells that are unknown or not run still need a manual check.');
  }
  out.push('');
  out.push('## All names');
  out.push('');
  out.push(`| Name | ${COLUMNS.map(([, l]) => l).join(' | ')} |`);
  out.push(`|---|${COLUMNS.map(() => '---').join('|')}|`);
  for (const r of results) {
    const label = r.name === mine.name && !subset ? `${r.name} (proposed)` : r.name;
    out.push(`| ${label} | ${COLUMNS.map(([k]) => cellText(r.cells[k])).join(' | ')} |`);
  }
  out.push('');
  if (shortlist && shortlist.length > 0) {
    out.push('## Backup shortlist');
    out.push('');
    out.push(
      'Score = number of `free` cells among npm package, GitHub, `.dev`, `.com` (0 to 4). Top five backups, ties broken by list order. ' +
        'The proposed name is shown above and is never cut.',
    );
    out.push('');
    out.push('| Rank | Name | Score |');
    out.push('|---|---|---|');
    shortlist.forEach((s, i) => out.push(`| ${i + 1} | ${s.name} | ${s.score} |`));
    out.push('');
  }
  return out.join('\n') + '\n';
}

export async function runAll(names, ctx, log = () => {}) {
  const results = [];
  for (const name of names) {
    log(`checking ${name}`);
    results.push(await checkCandidate(name, ctx));
  }
  return results;
}

export async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      names: { type: 'string' },
      out: { type: 'string' },
      candidates: { type: 'string' },
    },
  });
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = values.candidates ?? path.join(here, 'candidates.json');
  const data = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(data.candidates) || data.candidates[0] !== data.proposed) {
    process.stderr.write('candidates.json must list the proposed name first\n');
    return 1;
  }
  const subset = typeof values.names === 'string';
  const names = subset ? values.names.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : data.candidates;
  if (names.length === 0) {
    process.stderr.write('no names given\n');
    return 1;
  }
  const ctx = makeContext();
  const results = await runAll(names, ctx, (m) => process.stderr.write(`${m}\n`));
  const proposed = subset ? names[0] : data.proposed;
  const shortlist = subset ? [] : scoreShortlist(results, proposed);
  const md = renderAvailability({ results, proposed, shortlist, runAt: new Date().toISOString(), subset });
  if (values.out) await writeFile(values.out, md, 'utf8');
  process.stdout.write(md);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => {
      process.stderr.write(`${err?.message ?? err}\n`);
      process.exitCode = 1;
    },
  );
}
