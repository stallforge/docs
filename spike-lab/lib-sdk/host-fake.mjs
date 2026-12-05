// UNTESTED DRAFT
export class HostError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = 'HostError';
    this.code = code;
    this.details = details;
  }
}

const TABLE_RE = /^[a-z][a-z0-9_]{0,40}$/;
const EVENT_RE = /^[a-z][a-z0-9_.:-]{0,80}$/;
const copy = (value) => structuredClone(value);

export function createHost({ scope = 'default' } = {}) {
  const state = { scope };
  const plugins = new Map(); // name -> { manifest, handlers, sdk }
  const subs = []; // { plugin, event, handler }
  const tables = new Map(); // `${scope}|${plugin}|${table}` -> Map(id -> row)
  const series = new Map();
  const settings = new Map(); // plugin -> { key: value }
  const jobs = new Map(); // `${plugin}|${id}` -> { plugin, id, cron, handler }
  const logs = [];
  const emitted = [];
  let rowSeq = 0;

  function entry(plugin) {
    const found = plugins.get(plugin);
    if (!found) throw new HostError('unknown_plugin', `plugin ${plugin} is not attached`);
    return found;
  }

  function table(plugin, name) {
    if (typeof name !== 'string' || !TABLE_RE.test(name)) throw new HostError('bad_table', 'table name is not valid');
    const key = `${state.scope}|${plugin}|${name}`;
    if (!tables.has(key)) tables.set(key, new Map());
    return tables.get(key);
  }

  function requireHandler(plugin, handler) {
    if (typeof entry(plugin).handlers[handler] !== 'function') {
      throw new HostError('unknown_handler', `handler ${String(handler)} is not exported by ${plugin}`);
    }
  }

  const data = {
    insert(plugin, [name, row]) {
      const t = table(plugin, name);
      const id = row?.id === undefined ? `r${++rowSeq}` : String(row.id);
      if (t.has(id)) throw new HostError('conflict', `row ${id} already exists`);
      const stored = { ...copy(row ?? {}), id };
      t.set(id, stored);
      return copy(stored);
    },
    get(plugin, [name, id]) {
      const found = table(plugin, name).get(String(id));
      if (!found) throw new HostError('not_found', `row ${id} not found`);
      return copy(found);
    },
    list(plugin, [name, options = {}]) {
      const { where = {}, limit = 50, cursor = null } = options ?? {};
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new HostError('bad_limit', 'limit must be 1 to 500');
      let start = 0;
      if (cursor !== null) {
        const match = /^c(\d+)$/.exec(String(cursor));
        if (!match) throw new HostError('bad_cursor', 'cursor is not valid');
        start = Number(match[1]);
      }
      const all = [...table(plugin, name).values()].filter((row) =>
        Object.entries(where).every(([key, value]) => row[key] === value)
      );
      const items = all.slice(start, start + limit);
      const nextCursor = start + limit < all.length ? `c${start + limit}` : null;
      return { items: copy(items), nextCursor };
    },
    update(plugin, [name, id, patch]) {
      const t = table(plugin, name);
      const found = t.get(String(id));
      if (!found) throw new HostError('not_found', `row ${id} not found`);
      const merged = { ...found, ...copy(patch ?? {}), id: found.id };
      t.set(found.id, merged);
      return copy(merged);
    },
    delete(plugin, [name, id]) {
      const t = table(plugin, name);
      if (!t.delete(String(id))) throw new HostError('not_found', `row ${id} not found`);
      return { deleted: true };
    }
  };

  async function dispatch(source, name, payload) {
    if (typeof name !== 'string' || !EVENT_RE.test(name)) throw new HostError('bad_event', 'event name is not valid');
    emitted.push({ source, name, payload: copy(payload ?? null) });
    let delivered = 0;
    for (const sub of subs.filter((s) => s.event === name)) {
      const target = plugins.get(sub.plugin);
      if (!target) continue;
      try {
        await target.handlers[sub.handler](copy(payload ?? null), target.sdk);
        delivered += 1;
      } catch (error) {
        logs.push({ plugin: sub.plugin, message: 'handler_failed', fields: { handler: sub.handler, code: error?.code ?? 'error' } });
      }
    }
    return { delivered };
  }

  async function networkFetch(plugin, [url, init = {}]) {
    let target;
    try {
      target = new URL(url);
    } catch {
      throw new HostError('bad_url', 'url is not valid');
    }
    const allowed = entry(plugin).manifest.network?.domains ?? [];
    if (!allowed.includes(target.hostname)) {
      throw new HostError('network_domain_denied', `domain ${target.hostname} is not declared`);
    }
    const response = await fetch(target, {
      method: init?.method ?? 'GET',
      headers: init?.headers ?? {},
      body: init?.body ?? undefined,
      signal: AbortSignal.timeout(5000)
    });
    const body = await response.text();
    const headers = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    return { status: response.status, headers, body };
  }

  return {
    emitted,
    logs,
    setScope(next) {
      state.scope = String(next);
    },
    setSetting(plugin, key, value) {
      settings.set(plugin, { ...(settings.get(plugin) ?? {}), [key]: value });
    },
    attachPlugin({ manifest, handlers, sdk }) {
      plugins.set(manifest.name, { manifest, handlers: handlers ?? {}, sdk });
    },
    detachPlugin(name) {
      plugins.delete(name);
      for (let i = subs.length - 1; i >= 0; i -= 1) if (subs[i].plugin === name) subs.splice(i, 1);
      for (const key of [...jobs.keys()]) if (jobs.get(key).plugin === name) jobs.delete(key);
    },
    listJobs() {
      return [...jobs.values()].map((job) => ({ ...job }));
    },
    async emitExternal(name, payload) {
      return dispatch('core', name, payload);
    },
    async callHandler(plugin, handler, input = null) {
      requireHandler(plugin, handler);
      const target = entry(plugin);
      return target.handlers[handler](copy(input), target.sdk);
    },
    async runJob(plugin, id) {
      const job = jobs.get(`${plugin}|${id}`);
      if (!job) throw new HostError('not_found', `job ${id} is not registered`);
      return this.callHandler(plugin, job.handler, null);
    },
    async invoke(plugin, qualified, args) {
      entry(plugin);
      switch (qualified) {
        case 'data.insert':
        case 'data.get':
        case 'data.list':
        case 'data.update':
        case 'data.delete':
          return data[qualified.slice(5)](plugin, args);
        case 'settings.get': {
          const [key] = args;
          const value = settings.get(plugin)?.[key];
          if (value !== undefined) return value;
          const declared = entry(plugin).manifest.settings?.find((item) => item.key === key);
          return declared ? declared.default : null;
        }
        case 'numbers.next': {
          const [name] = args;
          const key = `${plugin}|${name}`;
          const value = (series.get(key) ?? 0) + 1;
          series.set(key, value);
          return { series: name, value };
        }
        case 'logger.info': {
          const [message, fields = null] = args;
          if (typeof message !== 'string') throw new HostError('bad_message', 'message must be a string');
          logs.push({ plugin, message, fields: copy(fields) });
          return null;
        }
        case 'events.emit':
          return dispatch(plugin, args[0], args[1] ?? null);
        case 'events.on': {
          const [event, handler] = args;
          if (typeof event !== 'string' || !EVENT_RE.test(event)) throw new HostError('bad_event', 'event name is not valid');
          requireHandler(plugin, handler);
          if (!subs.some((s) => s.plugin === plugin && s.event === event && s.handler === handler)) {
            subs.push({ plugin, event, handler });
          }
          return null;
        }
        case 'jobs.register': {
          const [id, cron, handler] = args;
          requireHandler(plugin, handler);
          jobs.set(`${plugin}|${id}`, { plugin, id, cron, handler });
          return null;
        }
        case 'network.fetch':
          return networkFetch(plugin, args);
        default:
          throw new HostError('unknown_method', `method ${qualified} does not exist`);
      }
    }
  };
}