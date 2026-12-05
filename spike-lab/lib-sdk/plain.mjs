// UNTESTED DRAFT
export class PlainDataError extends Error {
  constructor(path, reason) {
    super(`${path}: ${reason}`);
    this.name = 'PlainDataError';
    this.code = 'not_plain';
    this.details = { path };
  }
}

function describe(value) {
  if (value === null) return 'null';
  if (typeof value !== 'object') return typeof value;
  return value.constructor?.name ?? 'object';
}

// Accepts null, booleans, finite numbers, strings, arrays of plain values and
// objects (prototype Object.prototype or null) whose values are plain and that
// have no accessor properties and no symbol keys. Throws PlainDataError otherwise.
export function assertPlain(value, path = '$', ancestors = new Set()) {
  if (value === null) return;
  const kind = typeof value;
  if (kind === 'boolean' || kind === 'string') return;
  if (kind === 'number') {
    if (!Number.isFinite(value)) throw new PlainDataError(path, 'number is not finite');
    return;
  }
  if (kind !== 'object') throw new PlainDataError(path, `${kind} is not plain data`);
  if (ancestors.has(value)) throw new PlainDataError(path, 'circular reference');
  ancestors.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      if (!(i in value)) throw new PlainDataError(`${path}[${i}]`, 'sparse array hole');
      assertPlain(value[i], `${path}[${i}]`, ancestors);
    }
  } else {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new PlainDataError(path, `${describe(value)} is not a plain object`);
    }
    if (Object.getOwnPropertySymbols(value).length > 0) throw new PlainDataError(path, 'symbol keys are not plain data');
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor.get || descriptor.set) throw new PlainDataError(`${path}.${key}`, 'accessor property');
      assertPlain(descriptor.value, `${path}.${key}`, ancestors);
    }
  }
  ancestors.delete(value);
}