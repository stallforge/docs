// UNTESTED DRAFT
function parse(version) {
  return version.split('.').map((part) => Number(part));
}

export function satisfies(version, minimum) {
  const a = parse(version);
  const b = parse(minimum);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}