// UNTESTED DRAFT
export const REQUIRED_COLUMNS = [
  'id',
  'area',
  'what was missing or ambiguous',
  'what the plugin needed',
  'proposed sdk v0 change',
  'severity'
];

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

// Accepts a markdown table with the required columns and complete rows, or the
// evidence-backed statement "No SDK change was needed." plus an "Evidence:" line.
export function checkForcedChanges(text) {
  const tableLines = text.split('\n').filter((line) => line.trim().startsWith('|'));
  if (tableLines.length >= 2) {
    const header = cells(tableLines[0]).map((cell) => cell.toLowerCase());
    if (header.join('|') !== REQUIRED_COLUMNS.join('|')) {
      return { ok: false, count: 0, problems: ['header columns do not match the required columns'] };
    }
    const rows = tableLines.slice(2).map(cells);
    const problems = [];
    rows.forEach((row, index) => {
      if (row.length !== REQUIRED_COLUMNS.length || row.some((cell) => cell === '')) {
        problems.push(`row ${index + 1} is incomplete`);
      } else if (!['blocks', 'friction'].includes(row[5].toLowerCase())) {
        problems.push(`row ${index + 1} severity must be blocks or friction`);
      }
    });
    return { ok: problems.length === 0 && rows.length > 0, count: rows.length, problems };
  }
  if (/^No SDK change was needed\./m.test(text) && /^Evidence:\s*\S+/m.test(text)) {
    return { ok: true, count: 0, problems: [] };
  }
  return { ok: false, count: 0, problems: ['no table and no evidence-backed statement'] };
}