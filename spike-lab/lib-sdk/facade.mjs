// UNTESTED DRAFT
export class CapabilityDenied extends Error {
  constructor(plugin, capability) {
    super(`plugin ${plugin} lacks capability ${capability}`);
    this.name = 'CapabilityDenied';
    this.code = 'capability_denied';
    this.plugin = plugin;
    this.capability = capability;
  }
}

export const METHOD_CAPABILITY = Object.freeze({
  'events.emit': 'events:emit',
  'events.on': 'events:subscribe',
  'data.insert': 'data:own',
  'data.get': 'data:own',
  'data.list': 'data:own',
  'data.update': 'data:own',
  'data.delete': 'data:own',
  'settings.get': 'settings:read',
  'numbers.next': 'numbers:allocate',
  'jobs.register': 'jobs:register',
  'network.fetch': 'network:fetch',
  'logger.info': null
});

// Methods that took a callback in the first design and became handler-name registrations.
export const CALLBACK_REDESIGNS = Object.freeze([
  { method: 'events.on', was: 'on(name, callback)', now: 'on(name, handlerName)' },
  { method: 'jobs.register', was: 'register(id, cron, callback)', now: 'register(id, cron, handlerName)' }
]);

export function buildFacade({ manifest, transport, auditStore }) {
  const declared = new Set(manifest.capabilities ?? []);
  const isAllowed = (capability) => capability === null || declared.has(capability); // capability-check
  const deny = (capability) => {
    auditStore.record({ plugin: manifest.name, capability, outcome: 'denied' });
    throw new CapabilityDenied(manifest.name, capability);
  };

  const areas = {};
  const firstCapability = {};
  for (const [qualified, capability] of Object.entries(METHOD_CAPABILITY)) {
    const [area, method] = qualified.split('.');
    areas[area] ??= {};
    firstCapability[area] ??= capability;
    areas[area][method] = isAllowed(capability)
      ? (...args) => transport.call(manifest.name, qualified, args)
      : () => deny(capability);
  }

  const anyAllowed = (area) =>
    Object.keys(areas[area]).some((method) => isAllowed(METHOD_CAPABILITY[`${area}.${method}`]));

  return new Proxy(Object.create(null), {
    get(_target, prop) {
      if (typeof prop !== 'string' || !(prop in areas)) return undefined;
      if (!anyAllowed(prop)) return deny(firstCapability[prop]);
      return areas[prop];
    },
    has(_target, prop) {
      return typeof prop === 'string' && prop in areas && anyAllowed(prop);
    },
    ownKeys() {
      return Object.keys(areas).filter((area) => anyAllowed(area));
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop === 'string' && prop in areas && anyAllowed(prop)) {
        return { value: areas[prop], enumerable: true, configurable: true, writable: false };
      }
      return undefined;
    },
    set() {
      return false;
    },
    defineProperty() {
      return false;
    },
    deleteProperty() {
      return false;
    }
  });
}