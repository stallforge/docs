// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPgAvailable } from '../lib/pgtest.mjs';
import { PLUGIN_SCOPE, loadAttackContext, runSuite } from './attacks.mjs';
import { createDataLayer } from './data-layer.mjs';
import { DECLARED, QUICK_SIZES, TABLE_META } from './meta.mjs';
import { measureOverhead, loadWorkloadIds } from './overhead.mjs';
import { catalogChecks, createFixture, rlsOnlyRaw } from './setup.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

test('the scoped layer with forced row-level security leaks nothing, the unscoped control leaks, raw SQL is rejected', { skip }, async () => {
  const fixture = await createFixture({ sizes: QUICK_SIZES, prefix: 's09test' });
  try {
    const catalog = await catalogChecks(fixture);
    assert.equal(catalog.runtimeBypasses, false);
    assert.equal(catalog.rlsForced, true);

    const raw = await rlsOnlyRaw(fixture);
    assert.equal(raw.noContextRows, 0);
    assert.ok(raw.leakedRows > 0, 'a raw statement that sets the context setting must leak (documents why plugins get no raw SQL)');

    const ctx = await loadAttackContext(fixture.admin);
    const scopedLayer = createDataLayer({ pool: fixture.runtime, schema: 'scoped', tables: TABLE_META, declared: DECLARED });
    const own = await scopedLayer.withScope(PLUGIN_SCOPE, (ops) => ops.select('products', { limit: 5 }));
    assert.ok(own.length > 0 && own.every((row) => row.tenant_id === 'tenant_a'));

    const scopedResults = await runSuite({ layer: scopedLayer, schema: 'scoped', admin: fixture.admin, ctx });
    assert.ok(scopedResults.length >= 28);
    assert.equal(scopedResults.reduce((sum, entry) => sum + entry.leaked, 0), 0);
    const rawCases = scopedResults.filter((entry) => entry.raw);
    assert.ok(rawCases.length >= 4 && rawCases.every((entry) => entry.rejectedByLayer));

    const controlLayer = createDataLayer({ pool: fixture.runtime, schema: 'unscoped', tables: TABLE_META, declared: DECLARED, enforceScope: false });
    const controlResults = await runSuite({ layer: controlLayer, schema: 'unscoped', admin: fixture.admin, ctx });
    assert.ok(controlResults.reduce((sum, entry) => sum + entry.leaked, 0) >= 1, 'the control must leak, otherwise the attacks cannot detect leaks');
  } finally {
    await fixture.cleanup();
  }
});

test('the overhead measurement runs on equal transaction shapes and returns finite percentages', { skip }, async () => {
  const fixture = await createFixture({ sizes: QUICK_SIZES, prefix: 's09over' });
  try {
    const ids = await loadWorkloadIds(fixture.admin);
    const result = await measureOverhead({ fixture, ids, passTx: 40, repetitions: 2, warmup: 10 });
    assert.equal(result.primary.overheads.length, 2);
    assert.ok(Number.isFinite(result.primary.median));
    assert.ok(Number.isFinite(result.single.median));
  } finally {
    await fixture.cleanup();
  }
});