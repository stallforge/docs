// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { REQUIRED_COLUMNS, checkForcedChanges } from './forced-changes-check.mjs';

const header = `| ${REQUIRED_COLUMNS.join(' | ')} |\n|---|---|---|---|---|---|\n`;

test('a complete table passes and counts its rows', () => {
  const text = `${header}| FC-1 | crypto | a | b | c | friction |\n| FC-2 | data | a | b | c | blocks |\n`;
  const result = checkForcedChanges(text);
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
});

test('an incomplete row fails', () => {
  const result = checkForcedChanges(`${header}| FC-1 | crypto | a | | c | friction |\n`);
  assert.equal(result.ok, false);
});

test('a bad severity fails', () => {
  const result = checkForcedChanges(`${header}| FC-1 | crypto | a | b | c | minor |\n`);
  assert.equal(result.ok, false);
});

test('wrong columns fail', () => {
  const result = checkForcedChanges('| id | area |\n|---|---|\n| FC-1 | x |\n');
  assert.equal(result.ok, false);
});

test('an evidence-backed statement that nothing was needed passes with a count of zero', () => {
  const result = checkForcedChanges('No SDK change was needed.\n\nEvidence: all nine scenarios passed with the documented surface only.\n');
  assert.deepEqual(result, { ok: true, count: 0, problems: [] });
});

test('an empty file fails', () => {
  assert.equal(checkForcedChanges('').ok, false);
});