// UNTESTED DRAFT
import { AsyncLocalStorage } from 'node:async_hooks';

// Every hook call goes through callPlugin. Three consecutive failures, or a single call longer
// than slowMs, mark the plugin disabled; the caller then gets undefined (the default behavior).
export function createCallWrapper({ slowMs = 500, maxFailures = 3, onDisable = () => {} } = {}) {
  const als = new AsyncLocalStorage();
  let lastLong = null;

  function disable(plugin, reason) {
    if (plugin.state === 'disabled') return;
    plugin.state = 'disabled';
    plugin.disabled_reason = reason;
    plugin.disabled_at = Date.now();
    onDisable(plugin, reason);
  }

  function callPlugin(plugin, hookName, payload) {
    if (plugin.state !== 'active') return undefined;
    const hook = plugin.hooks.get(hookName);
    if (!hook) return undefined;
    return als.run({ plugin: plugin.name }, () => {
      const started = performance.now();
      let result;
      let failed = false;
      try {
        result = hook(payload);
      } catch {
        failed = true;
      }
      const elapsed = performance.now() - started;
      if (elapsed > 50) lastLong = { plugin: plugin.name, ended_at: Date.now(), elapsed_ms: Math.round(elapsed) };
      plugin.failures = failed ? plugin.failures + 1 : 0;
      if (elapsed > slowMs) disable(plugin, 'slow_call');
      else if (plugin.failures >= maxFailures) disable(plugin, 'repeated_failure');
      return failed ? undefined : result;
    });
  }

  return {
    callPlugin,
    currentPlugin: () => als.getStore()?.plugin ?? null,
    lastLongCall: () => lastLong
  };
}