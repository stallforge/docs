// UNTESTED DRAFT
import { satisfies } from '../vendor/mini-semver.js';
import { config } from './config';
import { makeId } from './ids';
import { addMinor, formatMinor } from './money';
import { chunk, clamp } from './util';

export interface Order {
  id: string;
  lines: string[];
}

export function onOrder(order: Order): { ref: string; total: string; batches: number } {
  const total = order.lines.reduce((sum, line) => addMinor(sum, line), '0');
  const batches = chunk(order.lines, clamp(config.retries, 1, 5)).length;
  return { ref: makeId(config.name, order.lines.length), total: formatMinor(total, 2), batches };
}

export function compatible(version: string): boolean {
  return satisfies(version, '1.2.0');
}