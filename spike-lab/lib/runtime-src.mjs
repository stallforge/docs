// Loads one module of the runtime under test by path, so a spike measures the real code and not a copy.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function runtimeSource() {
  const folder = process.env.RUNTIME_SRC;
  return typeof folder === 'string' && folder !== '' ? path.resolve(folder) : null;
}

/** Returns null when RUNTIME_SRC is not set. Throws when the file does not exist. */
export async function loadRuntime(relative) {
  const root = runtimeSource();
  if (root === null) return null;
  return import(pathToFileURL(path.join(root, relative)).href);
}
