// UNTESTED DRAFT
// usage: node build.mjs [--out dist] [--sourcemap]
import fs from 'node:fs';
import path from 'node:path';
import { rolldown } from 'rolldown';

const args = process.argv.slice(2);
const optionValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const outDir = path.resolve(optionValue('--out', 'dist'));
const sourcemap = args.includes('--sourcemap');

fs.rmSync(outDir, { recursive: true, force: true });
const bundle = await rolldown({ input: 'src/index.ts', platform: 'node' });
await bundle.write({ file: path.join(outDir, 'index.mjs'), format: 'esm', minify: true, sourcemap });
await bundle.close();
console.log(JSON.stringify({ built: true, sourcemap }));