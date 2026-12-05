// UNTESTED DRAFT
export default {
  async register(sdk) {
    await sdk.events.on('ping', 'onPing');
  }
};

export const handlers = {
  async onPing(payload, sdk) {
    await sdk.events.emit('pong', { n: payload.n });
  }
};

// Used only by the capability check: network access is not declared in the manifest.
export async function tryUndeclared(sdk) {
  return sdk.network.fetch('https://example.invalid');
}