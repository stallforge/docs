// UNTESTED DRAFT
// Prints one JSON line. Runs under Node or Bun; the namespace import keeps a missing export from being a syntax error.
import fs from 'node:fs';
import * as nodeCrypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const vector = JSON.parse(fs.readFileSync(path.join(here, 'vector.json'), 'utf8'));

const runtime = process.versions.bun ? 'bun' : 'node';
const version = process.versions.bun ?? process.versions.node;
const available = typeof nodeCrypto.argon2Sync === 'function';
let match = false;
let error = null;

if (available) {
  try {
    const tag = nodeCrypto.argon2Sync('argon2id', {
      message: Buffer.from(vector.password_hex, 'hex'),
      nonce: Buffer.from(vector.salt_hex, 'hex'),
      parallelism: vector.parallelism,
      tagLength: vector.tag_length,
      memory: vector.memory_kib,
      passes: vector.passes,
      secret: Buffer.from(vector.secret_hex, 'hex'),
      associatedData: Buffer.from(vector.ad_hex, 'hex')
    });
    match = Buffer.from(tag).toString('hex') === vector.tag_hex;
  } catch (caught) {
    error = String(caught?.message ?? caught).slice(0, 100);
  }
}

console.log(JSON.stringify({ runtime, version, available, match, error }));