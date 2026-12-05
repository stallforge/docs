// UNTESTED DRAFT
import { Hono } from 'hono';
import { getValidator } from './validators.mjs';

const messages = (errors) => (errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`);

function register(app, route) {
  const validate = getValidator(route.schema);
  if (route.method === 'GET') {
    app.on('GET', route.path, (c) => {
      if (!validate(c.req.query())) return c.json({ errors: messages(validate.errors) }, 400);
      return c.json({ ok: true, route: route.id });
    });
  } else {
    app.on('POST', route.path, async (c) => {
      let body;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ errors: ['body is not JSON'] }, 400);
      }
      if (!validate(body)) return c.json({ errors: messages(validate.errors) }, 400);
      return c.json({ ok: true, route: route.id });
    });
  }
}

// state is { coreRoutes: route[], plugins: [{ name, routes: route[] }] }. Uses Hono's default router.
export function buildApp(state) {
  const app = new Hono();
  app.get('/healthz', (c) => c.json({ ok: true }));
  for (const route of state.coreRoutes) register(app, route);
  for (const plugin of state.plugins) {
    for (const route of plugin.routes) register(app, route);
  }
  return app;
}

// Builds the app and sends one warm request so the router compiles. That compile is synchronous
// and is the stall being measured.
export async function rebuildAndWarm(state) {
  const app = buildApp(state);
  const response = await app.fetch(new Request('http://localhost/healthz'));
  await response.arrayBuffer();
  return app;
}