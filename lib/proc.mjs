// Process helpers: tree kill, liveness, command resolution on Windows.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const IS_WIN = process.platform === 'win32';

export function sleepSync(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, ms)); }

export function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Ends a process and every process it started (TOK-6, SAF-9, MB-04). */
export function killTree(pid) {
  if (!pid) return;
  if (IS_WIN) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } else {
    try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
  }
}

/** Start time of a process in ms, or null. Used only during recovery to avoid killing a reused PID. */
export function processStartTime(pid) {
  if (!IS_WIN || !pid) return null;
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    `$p = Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue; if ($p) { $p.StartTime.ToUniversalTime().ToString('o') }`],
  { encoding: 'utf8', windowsHide: true });
  const t = Date.parse((r.stdout || '').trim());
  return Number.isNaN(t) ? null : t;
}

/**
 * Resolves a command name to something spawn() can run without a shell.
 * npm's .cmd shims are unwrapped to `node <script.js>`, because Node refuses to spawn .cmd files without a shell.
 */
let appCodex;
/** The codex.exe bundled with the Codex desktop app (its folder changes on every app update, so it is looked up). */
export function codexAppPath() {
  if (appCodex && fs.existsSync(appCodex)) return appCodex;
  if (!IS_WIN) return null;
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    '(Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation'], { encoding: 'utf8', windowsHide: true });
  const loc = (r.stdout || '').trim();
  const exe = loc ? path.join(loc, 'app', 'resources', 'codex.exe') : null;
  appCodex = exe && fs.existsSync(exe) ? exe : null;
  return appCodex;
}

export function resolveCommand(name) {
  if (name === 'codex-app') {
    const p = codexAppPath();
    if (!p) throw new Error('command not found: the Codex desktop app (codex-app) is not installed; set "command" to "codex" to use the npm CLI');
    return { command: p, prefix: [] };
  }
  if (path.isAbsolute(name) && fs.existsSync(name)) return unwrap(name);
  const exts = IS_WIN ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').map((e) => e.toLowerCase()) : [''];
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const hasExt = path.extname(name) !== '';
  for (const d of dirs) {
    const candidates = hasExt ? [name] : exts.map((e) => name + e);
    for (const c of candidates) {
      const full = path.join(d, c);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) return unwrap(full);
    }
  }
  throw new Error(`command not found: ${name}`);
}

function unwrap(full) {
  const ext = path.extname(full).toLowerCase();
  if (ext === '.exe' || ext === '' || !IS_WIN) return { command: full, prefix: [] };
  if (ext === '.cmd' || ext === '.bat') {
    const text = fs.readFileSync(full, 'utf8');
    const m = text.match(/"%dp0%\\([^"]+?\.(?:js|mjs|cjs))"/i);
    if (m) {
      const script = path.join(path.dirname(full), m[1]);
      if (fs.existsSync(script)) return { command: process.execPath, prefix: [script] };
    }
    throw new Error(`cannot run ${full} without a shell; point the agent's "command" at its .exe or .js instead`);
  }
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return { command: process.execPath, prefix: [full] };
  throw new Error(`cannot run ${full}: unsupported file type`);
}
