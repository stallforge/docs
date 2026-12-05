// UNTESTED DRAFT
import { assertPlain } from './plain.mjs';

export function toPlainError(error) {
  let details = null;
  if (error && typeof error === 'object' && error.details !== undefined) {
    try {
      assertPlain(error.details);
      details = structuredClone(error.details);
    } catch {
      details = null;
    }
  }
  return {
    code: typeof error?.code === 'string' ? error.code : 'error',
    message: String(error?.message ?? error),
    details
  };
}

// Every argument and result is checked with assertPlain and copied with
// structuredClone; every thrown error becomes a plain { code, message, details }.
export function createLoopbackTransport(host) {
  const stats = { calls: 0, rejected: 0 };
  return {
    name: 'loopback',
    stats,
    async call(plugin, qualified, args) {
      stats.calls += 1;
      let sent;
      try {
        assertPlain(args, '$args');
        sent = structuredClone(args);
      } catch (error) {
        stats.rejected += 1;
        throw toPlainError(error);
      }
      let result;
      try {
        result = await host.invoke(plugin, qualified, sent);
      } catch (error) {
        throw toPlainError(error);
      }
      try {
        assertPlain(result, '$result');
        return structuredClone(result);
      } catch (error) {
        throw toPlainError(error);
      }
    }
  };
}