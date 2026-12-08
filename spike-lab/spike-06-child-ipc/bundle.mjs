const rows = (count, seed) =>
  Array.from({ length: count }, (_, i) => ({
    id: seed * 1000 + i,
    name: `item-${i}`,
    qty: i,
    price: String(i * 100),
    note: 'x'.repeat(24),
  }));

export const handlers = {
  echoRows: async (input) => ({ seed: input.seed, rows: rows(20, input.seed) }),
  sdkTimed: async (input, ctx) => {
    const samples = [];
    for (let i = 0; i < input.n; i += 1) {
      const start = performance.now();
      await ctx.sdk.settings.get('k');
      samples.push(performance.now() - start);
    }
    return { samples };
  },
  sdkBurst: async (input, ctx) => {
    const done = await Promise.allSettled(
      Array.from({ length: input.n }, (_, i) => ctx.sdk.settings.get(`k${i}`)),
    );
    return { ok: done.filter((entry, i) => entry.status === 'fulfilled' && entry.value?.echo === `k${i}`).length };
  },
  hog: async () => {
    const keep = [];
    for (;;) keep.push('x'.repeat(1_000_000) + keep.length);
  },
};

export default { async activate() {}, async dispose() {} };
