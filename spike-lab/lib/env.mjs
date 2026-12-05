// UNTESTED DRAFT
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const MB = 1024 * 1024;

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function runCommand(command, args, cwd) {
  try {
    const output = execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const trimmed = output.trim();
    return trimmed === '' ? null : trimmed;
  } catch {
    return null;
  }
}

function cpuModel() {
  const cpus = os.cpus();
  if (cpus.length > 0 && cpus[0].model) return cpus[0].model.trim();
  const info = readText('/proc/cpuinfo');
  if (info !== null) {
    const match = /^model name\s*:\s*(.+)$/m.exec(info);
    if (match) return match[1].trim();
  }
  return null;
}

function cpuCores() {
  const count = os.cpus().length;
  if (count > 0) return count;
  const info = readText('/proc/cpuinfo');
  if (info !== null) {
    const found = info.match(/^processor\s*:/gm);
    if (found) return found.length;
  }
  return typeof os.availableParallelism === 'function' ? os.availableParallelism() : null;
}

function osName() {
  const text = readText('/etc/os-release');
  if (text === null) return null;
  const match = /^PRETTY_NAME=(.*)$/m.exec(text);
  if (!match) return null;
  return match[1].trim().replace(/^"|"$/g, '');
}

function inContainer() {
  if (fs.existsSync('/.dockerenv')) return true;
  const cgroup = readText('/proc/1/cgroup');
  return cgroup !== null && /docker|containerd|kubepods|podman/.test(cgroup);
}

function cgroupMemoryLimitMb() {
  const v2 = readText('/sys/fs/cgroup/memory.max');
  const raw = (v2 !== null ? v2 : readText('/sys/fs/cgroup/memory/memory.limit_in_bytes') ?? '').trim();
  if (raw === '' || raw === 'max') return null;
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes >= 2 ** 60) return null;
  return Math.round(bytes / MB);
}

function cgroupCpu() {
  const raw = readText('/sys/fs/cgroup/cpu.max');
  if (raw === null) return { max: null, cores: null };
  const text = raw.trim();
  const [quota, period] = text.split(/\s+/);
  if (quota === 'max') return { max: text, cores: null };
  const cores = Number(quota) / Number(period);
  return { max: text, cores: Number.isFinite(cores) ? Math.round(cores * 100) / 100 : null };
}

function fileSystemInfo(cwd) {
  const type = runCommand('stat', ['-f', '-c', '%T', '.'], cwd);
  const df = runCommand('df', ['-kP', '.'], cwd);
  let freeMb = null;
  if (df !== null) {
    const lines = df.split('\n');
    const columns = lines[lines.length - 1].trim().split(/\s+/);
    const availableKb = Number(columns[3]);
    if (Number.isFinite(availableKb)) freeMb = Math.round(availableKb / 1024);
  }
  return { type, freeMb };
}

export function captureEnvironment({ cwd = process.cwd() } = {}) {
  const cpu = cgroupCpu();
  const disk = fileSystemInfo(cwd);
  return {
    cpu_model: cpuModel(),
    cpu_cores: cpuCores(),
    memory_total_mb: Math.round(os.totalmem() / MB),
    os_name: osName(),
    os_release: os.release(),
    kernel: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    node_version: process.version,
    in_container: inContainer(),
    cgroup_memory_limit_mb: cgroupMemoryLimitMb(),
    cgroup_cpu_max: cpu.max,
    cgroup_cpu_quota_cores: cpu.cores,
    fs_type: disk.type,
    fs_free_mb: disk.freeMb,
    docker_version: runCommand('docker', ['--version'], cwd),
    git_commit: runCommand('git', ['rev-parse', 'HEAD'], cwd)
  };
}
