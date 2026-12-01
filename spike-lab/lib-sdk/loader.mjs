// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import AjvModule from 'ajv/dist/2020.js';
import { buildFacade } from './facade.mjs';
import { createDirectTransport } from './transport-direct.mjs';

const Ajv2020 = AjvModule.default ?? AjvModule;

export const SDK_VERSION = '0.1.0';

const ajv = new Ajv2020({ strict: true, allErrors: false, $data: false });
const validateSchema = ajv.compile(
  JSON.parse(fs.readFileSync(new URL('./manifest.schema.json', import.meta.url), 'utf8'))
);

export function validateManifest(manifest) {
  const ok = validateSchema(manifest);
  const errors = ok ? [] : (validateSchema.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`);
  return { ok, errors };
}

function parts(version) {
  return version.replace(/^[\^~>=v ]+/, '').split('.').map(Number);
}

export function sdkSatisfies(range, version) {
  const [rMajor, rMinor, rPatch] = parts(range);
  const [vMajor, vMinor, vPatch] = parts(version);
  const cmp = vMajor - rMajor || vMinor - rMinor || vPatch - rPatch;
  if (range.startsWith('>=')) return cmp >= 0;
  if (range.startsWith('~')) return vMajor === rMajor && vMinor === rMinor && vPatch >= rPatch;
  if (range.startsWith('^')) {
    if (rMajor > 0) return vMajor === rMajor && cmp >= 0;
    return vMajor === 0 && vMinor === rMinor && vPatch >= rPatch;
  }
  return cmp === 0;
}

function refused(errors) {
  return { state: 'refused', plugin: null, errors };
}

export async function loadPlugin({ dir, host, auditStore, transport = createDirectTransport(host) }) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  } catch (error) {
    return refused([`manifest unreadable: ${error.message}`]);
  }
  const check = validateManifest(manifest);
  if (!check.ok) return refused(check.errors);
  if (!sdkSatisfies(manifest.sdk, SDK_VERSION)) {
    return refused([`sdk range ${manifest.sdk} does not accept ${SDK_VERSION}`]);
  }
  const entryPath = path.resolve(dir, manifest.entry);
  const relative = path.relative(path.resolve(dir), entryPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return refused(['entry escapes the plugin folder']);

  const sdk = buildFacade({ manifest, transport, auditStore });
  let mod;
  try {
    mod = await import(pathToFileURL(entryPath).href);
  } catch (error) {
    return refused([`entry failed to import: ${error.message}`]);
  }
  if (!mod.default || typeof mod.default.register !== 'function') return refused(['entry has no default register function']);

  host.attachPlugin({ manifest, handlers: mod.handlers ?? {}, sdk });
  try {
    await mod.default.register(sdk);
  } catch (error) {
    host.detachPlugin(manifest.name);
    return refused([`register failed: ${error?.message ?? error?.code ?? 'error'}`]);
  }
  return { state: 'active', plugin: { name: manifest.name, manifest, module: mod, sdk }, errors: [] };
}

export async function unloadPlugin(loaded, host) {
  const mod = loaded.plugin.module;
  if (typeof mod.default?.dispose === 'function') await mod.default.dispose();
  host.detachPlugin(loaded.plugin.name);
}