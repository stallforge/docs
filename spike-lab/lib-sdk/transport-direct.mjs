// UNTESTED DRAFT
// Passes JavaScript values to the host untouched.
export function createDirectTransport(host) {
  return {
    name: 'direct',
    async call(plugin, qualified, args) {
      return host.invoke(plugin, qualified, args);
    }
  };
}