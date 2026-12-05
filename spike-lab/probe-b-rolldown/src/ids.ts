// UNTESTED DRAFT
export function makeId(prefix: string, n: number): string {
  return `${prefix}-${n.toString(36).padStart(4, '0')}`;
}

export function isId(value: string): boolean {
  return /^[a-z]+-[0-9a-z]{4,}$/.test(value);
}