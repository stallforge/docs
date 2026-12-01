// UNTESTED DRAFT
import { createAuditStore } from './audit.mjs';
import { createHost } from './host-fake.mjs';
import { createDirectTransport } from './transport-direct.mjs';
import { createLoopbackTransport } from './transport-loopback.mjs';

// A fresh host, audit store and transport. kind is 'direct' or 'loopback'.
export function createFixture({ transport = 'direct', scope } = {}) {
  const host = createHost({ scope });
  const auditStore = createAuditStore();
  const chosen = transport === 'loopback' ? createLoopbackTransport(host) : createDirectTransport(host);
  return { host, auditStore, transport: chosen };
}