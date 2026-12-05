// UNTESTED DRAFT
import { config } from './config';
import { compatible, onOrder } from './handlers';
import { isId } from './ids';

export const handlers = { onOrder };

export default {
  name: config.name,
  check(version: string): boolean {
    return compatible(version) && isId('plugin-0001');
  }
};