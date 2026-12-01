// UNTESTED DRAFT
const base = {
  name: 'sample',
  version: '1.0.0',
  sdk: '^0.1.0',
  type: 'example',
  entry: 'index.mjs',
  capabilities: ['events:emit']
};

function variant(mutate) {
  const manifest = structuredClone(base);
  mutate(manifest);
  return manifest;
}

// Five malformed manifests; each must be rejected by the schema.
export const MALFORMED = [
  { id: 'missing-name', manifest: variant((m) => { delete m.name; }) },
  { id: 'bad-semver-version', manifest: variant((m) => { m.version = '1.0'; }) },
  { id: 'unknown-capability', manifest: variant((m) => { m.capabilities = ['events:emit', 'files:write']; }) },
  { id: 'extra-top-level-property', manifest: variant((m) => { m.unexpected = true; }) },
  { id: 'network-without-capability', manifest: variant((m) => { m.network = { domains: ['example.test'] }; }) }
];