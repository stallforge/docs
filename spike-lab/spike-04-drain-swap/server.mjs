// UNTESTED DRAFT
// usage: node server.mjs --db <sqlite file> --port <port>
// Runs as a child process of run.mjs so that unexpected exits are observable.
import { pathToFileURL } from 'node:url';
import { serve } from '@hono/node-server';
import { createRuntime } from './runtime.mjs';

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dbPath = argValue('--db');
  const port = Number(argValue('--port'));
  if (!dbPath || !Number.isInteger(port)) {
    console.error('usage: node server.mjs --db <file> --port <port>');
    process.exit(1);
  }
  const runtime = createRuntime({ dbPath });
  const server = serve({ fetch: (request) => runtime.handle(request), port, hostname: '127.0.0.1' }, () => {
    runtime.markBaseline();
    console.log(JSON.stringify({ listening: port }));
  });
  const stop = () => {
    runtime.close();
    server.close();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}