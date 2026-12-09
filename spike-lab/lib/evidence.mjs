// Validates producer evidence files and recomputes every locked metric from raw rows.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const KEYS = {
  '08': ['format', 'spike', 'produced_at', 'producer', 'browser', 'shell', 'tier3', 'kit', 'control'],
  '11': [
    'format',
    'spike',
    'produced_at',
    'producer',
    'happy',
    'refusals',
    'writes_before_verify',
    'install_scripts_run',
    'detach',
    'revocation',
    'install_ms',
    'bundle_kb',
  ],
};

export class EvidenceError extends Error {}

const bad = (message) => {
  throw new EvidenceError(message);
};

const num = (value, where) =>
  Number.isFinite(value) && value >= 0 ? value : bad(`${where} must be a number of zero or more`);

const bool = (value, where) => (typeof value === 'boolean' ? value : bad(`${where} must be true or false`));

export function sha256Hex(raw) {
  return createHash('sha256').update(raw).digest('hex');
}

function checkStrings(value, where) {
  if (typeof value === 'string') {
    if (value.length > 80 || value.includes('://')) bad(`${where} holds a long string or a URL`);
  } else if (Array.isArray(value)) {
    value.forEach((entry, i) => checkStrings(entry, `${where}[${i}]`));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) checkStrings(v, `${where}.${k}`);
  }
}

/** Returns { status: 'missing' } or { status: 'ok', evidence, sha256 }. Throws EvidenceError for a broken contract. */
export function readEvidence(spike, dir = process.env.EVIDENCE_DIR) {
  if (!dir) return { status: 'missing', reason: 'EVIDENCE_DIR is not set' };
  const file = path.join(dir, `spike-${spike}.json`);
  if (!fs.existsSync(file)) return { status: 'missing', reason: `spike-${spike}.json is not in the evidence folder` };
  const raw = fs.readFileSync(file);
  let evidence;
  try {
    evidence = JSON.parse(raw.toString('utf8'));
  } catch {
    bad('the file is not JSON');
  }
  if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)) bad('the file is not a JSON object');
  const allowed = KEYS[spike];
  if (!allowed) bad(`unknown spike ${spike}`);
  for (const key of Object.keys(evidence)) if (!allowed.includes(key)) bad(`unknown key ${key}`);
  if (evidence.format !== 1 || evidence.spike !== spike) bad('format or spike does not match');
  const at = Date.parse(evidence.produced_at);
  if (!Number.isFinite(at) || at > Date.now() + 60_000) bad('produced_at is missing or in the future');
  if (typeof evidence.producer !== 'string' || evidence.producer.length === 0) bad('producer is missing');
  if (spike === '08' && (typeof evidence.browser !== 'string' || evidence.browser.length === 0)) {
    bad('browser is missing');
  }
  checkStrings(evidence, 'evidence');
  return { status: 'ok', evidence, sha256: sha256Hex(raw) };
}

/** Recompute the s08 ids from the raw rows. Ratios are never read from the file. */
export function metrics08(e) {
  const rows = Array.isArray(e.kit?.components) ? e.kit.components : bad('kit.components must be a list');
  for (const row of rows) {
    if (typeof row?.name !== 'string' || row.name.length === 0) bad('kit component name is missing');
    num(row.violations, 'kit violation');
  }
  const clean = rows.filter((row) => row.violations === 0).length;
  return {
    's08.csp_violations': num(e.shell.csp_violations, 'shell.csp_violations') + rows.reduce((sum, row) => sum + row.violations, 0),
    's08.react_instances': num(e.shell.react_instances, 'shell.react_instances'),
    's08.tier3_module_renders': bool(e.tier3.rendered, 'tier3.rendered'),
    's08.kit_components_without_violation_ratio': rows.length === 0 ? 0 : clean / rows.length,
    's08.inline_script_bodies_besides_import_map': num(
      e.shell.inline_script_bodies_besides_import_map,
      'inline scripts',
    ),
    's08.control_violation_detected': num(e.control.violations, 'control.violations'),
    's08.control_bundled_react_instances': num(e.control.bundled_react_instances, 'control.bundled_react_instances'),
    's08.kit_components_loaded': rows.length,
    's08.shell_first_load_kb': num(e.shell.first_load_kb, 'shell.first_load_kb'),
    's08.tier3_module_kb': num(e.tier3.module_kb, 'tier3.module_kb'),
  };
}

/** Recompute the s11 ids from the raw rows. Step names must be unique. */
export function metrics11(e) {
  const happy = Array.isArray(e.happy) ? e.happy : bad('happy must be a list');
  const refusals = Array.isArray(e.refusals) ? e.refusals : bad('refusals must be a list');
  if (new Set(happy.map((row) => row.step)).size !== happy.length) bad('happy steps are not unique');
  if (new Set(refusals.map((row) => row.case)).size !== refusals.length) bad('refusal cases are not unique');
  for (const row of happy) {
    if (typeof row?.step !== 'string' || row.step.length === 0) bad('happy step name is missing');
    bool(row.passed, 'passed');
  }
  const refused = refusals.filter((row) => bool(row.refused, 'refused') && num(row.files_written, 'files_written') === 0)
    .length;
  return {
    's11.happy_steps_passed_ratio':
      happy.length === 0 ? 0 : happy.filter((row) => row.passed === true).length / happy.length,
    's11.refusals_ratio': refusals.length === 0 ? 0 : refused / refusals.length,
    's11.writes_before_verify': num(e.writes_before_verify, 'writes_before_verify'),
    's11.install_scripts_run': num(e.install_scripts_run, 'install_scripts_run'),
    's11.data_kept_after_detach': bool(e.detach.data_kept, 'detach.data_kept'),
    's11.revoked_critical_auto_disabled': bool(e.revocation.critical_auto_disabled, 'revocation.critical_auto_disabled'),
    's11.happy_steps_total': happy.length,
    's11.refusal_cases_total': refusals.length,
    's11.tamper_changed_bytes_cases': refusals.filter((row) => row.changed_bytes === true).length,
    's11.install_ms': num(e.install_ms, 'install_ms'),
    's11.bundle_kb': num(e.bundle_kb, 'bundle_kb'),
  };
}
