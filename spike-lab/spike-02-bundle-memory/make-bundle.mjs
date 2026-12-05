// UNTESTED DRAFT
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CLEAN_RETURN = `
  return {
    async dispose() {
      clearInterval(repeating);
      clearTimeout(longTimer);
      ctx.emitter.off('tick', onTick);
      offAbort();
      await new Promise((resolve) => server.close(resolve));
    }
  };`;

// The leaky variant disposes nothing. forceCleanup exists only so a test or the harness can
// release the leaked handles afterwards; it is never called by the measurement.
const LEAKY_RETURN = `
  return {
    async dispose() {},
    forceCleanup() {
      clearInterval(repeating);
      clearTimeout(longTimer);
      ctx.emitter.off('tick', onTick);
      offAbort();
      server.close();
    }
  };`;

function activationCode(leaky) {
  return `
import net from 'node:net';
import { once } from 'node:events';

export async function activate(ctx) {
  runAll();
  const repeating = setInterval(() => { ctx.touch(); }, 60000);
  const longTimer = setTimeout(() => { ctx.touch(); }, 3600000);
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const onTick = () => { ctx.touch(); };
  ctx.emitter.on('tick', onTick);
  const offAbort = ctx.registerAbort(() => { ctx.touch(); });
${leaky ? LEAKY_RETURN : CLEAN_RETURN}
}
`;
}

// Generates the source of a single-file ES module bundle of at least sizeKb kilobytes. Every
// version embeds its own label in many functions and tables, so its SHA-256 differs.
export function makeBundleSource({ sizeKb, version, leaky = false }) {
  const target = sizeKb * 1024;
  const parts = [`export const VERSION_TAG = ${JSON.stringify(version)};`];
  const names = [];
  let length = parts[0].length;
  let i = 0;
  while (length < target) {
    const chunk = `
export function fn${i}(a, b) {
  const t${i} = [${i}, ${i * 7 + 3}, ${i * 13 + 5}, ${i * 31 + 11}];
  let x = (a * ${i + 1}) ^ (b + ${i * 3});
  for (const v of t${i}) x = (x + v) % 1000003;
  return ${JSON.stringify(`${version}-label-${i}-`)} + String(x);
}
export const table${i} = ${JSON.stringify({ id: i, label: `${version}-entry-${i}`, values: [i, i + 1, i + 2, i + 3] })};
`;
    parts.push(chunk);
    names.push(`fn${i}`);
    length += chunk.length;
    i += 1;
  }
  parts.push(`const ALL = [${names.join(',')}];
function runAll() {
  let total = 0;
  for (const f of ALL) total += f(1, 2).length;
  return total;
}`);
  parts.push(activationCode(leaky));
  return parts.join('\n');
}

// Writes the bundle to <baseDir>/plugins/<pluginName>/<sha256>.mjs. A path is never written twice,
// so a path is never imported twice.
export function writeBundle(baseDir, pluginName, source) {
  const sha256 = createHash('sha256').update(source).digest('hex');
  const dir = path.join(baseDir, 'plugins', pluginName);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${sha256}.mjs`);
  if (fs.existsSync(file)) throw new Error('a bundle path must never be imported twice');
  fs.writeFileSync(file, source);
  return { file, sha256, bytes: Buffer.byteLength(source) };
}