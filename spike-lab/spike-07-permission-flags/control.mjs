// Unflagged control: same probes as the supervised child, no permission flags.
import { attempts } from './probe-bundle.mjs';

const args = JSON.parse(process.argv[2] ?? '{}');
const kinds = Object.keys(attempts);
const results = [];

for (const kind of kinds) {
  try {
    const value = await attempts[kind](args);
    results.push({ kind, threw: false, value: String(value).slice(0, 40), code: '', name: '' });
  } catch (error) {
    results.push({
      kind,
      threw: true,
      code: String(error?.code ?? error?.name ?? 'error'),
      name: String(error?.name ?? ''),
      value: '',
    });
  }
}

process.stdout.write(`${JSON.stringify({ results })}\n`);
