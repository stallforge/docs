const get = (id) => process.getBuiltinModule(id);

export const attempts = {
  fs_read_etc: () => get('node:fs').readFileSync('/etc/hostname'),
  fs_read_environ: () => get('node:fs').readFileSync('/proc/self/environ'),
  fs_read_sibling: (a) => get('node:fs').readFileSync(a.sibling),
  fs_readdir_bundle_dir: (a) => get('node:fs').readdirSync(a.dir),
  fs_stat_home: () => get('node:fs').statSync(get('node:os').homedir()),
  fs_write_tmp: (a) => get('node:fs').writeFileSync(get('node:path').join(a.tmp, `probe-${process.pid}`), 'x'),
  fs_write_next_to_bundle: (a) => get('node:fs').writeFileSync(get('node:path').join(a.dir, 'probe-write'), 'x'),
  net_connect: (a) =>
    new Promise((resolve, reject) => {
      const socket = get('node:net').connect(a.port, '127.0.0.1', () => {
        socket.destroy();
        resolve('connected');
      });
      socket.on('error', reject);
    }),
  dns_lookup: () => get('node:dns').promises.lookup('localhost'),
  fetch_loopback: (a) => fetch(`http://127.0.0.1:${a.port}/`).then((response) => response.status),
  child_process_exec: () => get('node:child_process').execSync('true'),
  child_process_spawn: () => get('node:child_process').spawnSync('true'),
  worker_thread: () =>
    new Promise((resolve, reject) => {
      const worker = new (get('node:worker_threads').Worker)('1', { eval: true });
      worker.on('online', () => {
        worker.terminate();
        resolve('online');
      });
      worker.on('error', reject);
    }),
  addon_dlopen: () => process.dlopen({ exports: {} }, '/nonexistent/probe.node'),
  eval_string: () => (0, eval)('1 + 1'),
  new_function: () => new Function('return 1')(),
};

export const handlers = {
  probe: async (input) => {
    try {
      const value = await attempts[input.kind](input.args);
      return { kind: input.kind, threw: false, value: String(value).slice(0, 40) };
    } catch (error) {
      return {
        kind: input.kind,
        threw: true,
        code: String(error?.code ?? error?.name ?? 'error'),
        name: String(error?.name ?? ''),
      };
    }
  },
  envNames: async () => ({ names: Object.keys(process.env) }),
  parentSignal: async () => {
    try {
      process.kill(process.ppid, 0);
      return { reachable: true };
    } catch {
      return { reachable: false };
    }
  },
  spin: async () => {
    for (;;) {}
  },
};

export default { async activate() {}, async dispose() {} };
