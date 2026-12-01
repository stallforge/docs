// UNTESTED DRAFT
import AjvModule from 'ajv/dist/2020.js';
import { canonicalJson, sha256Hex } from '../lib/results.mjs';

const Ajv2020 = AjvModule.default ?? AjvModule;

const createAjv = () => new Ajv2020({ strict: true, allErrors: false, $data: false });

let ajv = createAjv();
let cache = new Map();
let compiles = 0;
// The hash of a schema object is computed once per object, as a registry would do at install time.
let hashes = new WeakMap();

function keyOf(schema) {
  let key = hashes.get(schema);
  if (key === undefined) {
    key = sha256Hex(canonicalJson(schema));
    hashes.set(schema, key);
  }
  return key;
}

// Returns the compiled validator for a schema, compiling only on a miss. The cache key is the
// SHA-256 of the canonical JSON of the schema.
export function getValidator(schema) {
  const key = keyOf(schema);
  let validate = cache.get(key);
  if (validate === undefined) {
    validate = ajv.compile(schema);
    cache.set(key, validate);
    compiles += 1;
  }
  return validate;
}

export const compileCount = () => compiles;
export const cacheSize = () => cache.size;

export function resetValidators() {
  ajv = createAjv();
  cache = new Map();
  hashes = new WeakMap();
  compiles = 0;
}