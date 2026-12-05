// UNTESTED DRAFT
// Loader-owned registrars: a plugin never creates a timer or job itself. The registrar records
// what the plugin asked for, arms it on start() and cancels everything on dispose().
export function createRegistrar(pluginName) {
  const routes = [];
  const hooks = new Map();
  const jobs = [];
  const timers = [];
  const armed = new Set();
  let started = false;
  let disposed = false;

  return {
    pluginName,
    routes,
    hooks,
    addRoute(method, path, handler) {
      routes.push({ method, path, handler });
    },
    addHook(name, fn) {
      hooks.set(name, fn);
    },
    addJob(id, everyMs, fn) {
      jobs.push({ id, everyMs, fn });
    },
    addTimer(afterMs, fn) {
      timers.push({ afterMs, fn });
    },
    start() {
      if (started || disposed) return;
      started = true;
      for (const job of jobs) armed.add(setInterval(job.fn, job.everyMs));
      for (const timer of timers) armed.add(setTimeout(timer.fn, timer.afterMs));
    },
    dispose() {
      disposed = true;
      for (const handle of armed) {
        clearInterval(handle);
        clearTimeout(handle);
      }
      armed.clear();
    },
    ownedCount() {
      return armed.size;
    }
  };
}

// Reference-counted timers that keep the process alive; the handle check compares this with a baseline.
export function activeTimeouts() {
  return process.getActiveResourcesInfo().filter((kind) => kind === 'Timeout').length;
}