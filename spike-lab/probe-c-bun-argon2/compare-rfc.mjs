// UNTESTED DRAFT
// usage: node compare-rfc.mjs <path to a saved copy of the RFC text>
// Reads the Argon2id test vector from the RFC text and compares it with vector.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rfcPath = process.argv[2];
if (!rfcPath) {
  console.error('usage: node compare-rfc.mjs <rfc text file>');
  process.exit(1);
}
const text = fs.readFileSync(rfcPath, 'utf8');
const vector = JSON.parse(fs.readFileSync(path.join(here, 'vector.json'), 'utf8'));

const headings = [...text.matchAll(/Argon2id\s+Test\s+Vectors?/gi)];
if (headings.length === 0) {
  console.error('no Argon2id test vector section found in the text');
  process.exit(1);
}
const section = text.slice(headings[headings.length - 1].index);

function field(label) {
  // RFC uses Password[32]: ... for most fields, but Tag is "Tag:" without a length suffix.
  const match = new RegExp(`${label}(?:\\[\\d+\\])?:\\s*((?:[0-9a-f]{2}\\s+)+)`, 'i').exec(section);
  return match ? match[1].replace(/\s+/g, '').toLowerCase() : null;
}

const found = {
  password_hex: field('Password'),
  salt_hex: field('Salt'),
  secret_hex: field('Secret'),
  ad_hex: field('Associated data'),
  tag_hex: field('Tag')
};
let allMatch = true;
for (const [key, value] of Object.entries(found)) {
  const same = value !== null && value === vector[key];
  if (!same) allMatch = false;
  console.log(`${key}: ${value === null ? 'not found in the RFC text' : same ? 'matches' : 'DIFFERS'}`);
}
process.exit(allMatch ? 0 : 1);