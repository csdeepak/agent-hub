// Test harness: a real hub process per test, fresh data folder, random port, fake agents (test plan: "Rules for every test").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.mjs';
import { loadConfig, DEFAULT_LIMITS } from '../lib/config.mjs';
import { checkInvariants } from './invariants.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');
export const HUB = path.join(ROOT, 'hub.mjs');
export const FAKE = path.join(HERE, 'fake-agent.mjs');
export const TMP = path.join(os.tmpdir(), 'agent-hub-tests');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function fakeAgents(over = {}) {
  return {
    claude: { kind: 'fake', script: FAKE, concurrency: 2, runsPerHour: 10000, ...(over.claude || {}) },
    codex: { kind: 'fake', script: FAKE, parser: 'codex-jsonl', extraArgs: ['--format', 'codex'], concurrency: 2, runsPerHour: 10000, ...(over.codex || {}) },
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'claude' && k !== 'codex')),
  };
}

export class Hub {
  constructor(name, { limits = {}, agents = null, roots = null } = {}) {
    this.name = name;
    this.dir = path.join(TMP, `${name}-${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`);
    this.data = path.join(this.dir, 'data');
    this.work = path.join(this.dir, 'work');
    this.configFile = path.join(this.dir, 'hub.config.json');
    fs.mkdirSync(this.work, { recursive: true });
    this.cfg = { port: 0, roots: roots || [this.work], limits: { retryDelaysSec: [1, 1, 1], runTimeoutMin: 2, ...limits }, agents: agents || fakeAgents() };
    this.writeConfig(this.cfg);
    this.env = { ...process.env, HUB_DATA: this.data, HUB_CONFIG: this.configFile };
    delete this.env.HUB_AGENT_RUN;
    this.proc = null; this.port = null; this.output = ''; this._store = null;
  }

  writeConfig(cfg) { this.cfg = cfg; fs.writeFileSync(this.configFile, JSON.stringify(cfg, null, 2)); this.config(); this._store?.close(); this._store = null; }
  get limits() { return { ...DEFAULT_LIMITS, ...this.cfg.limits }; }
  config() { try { this.lastGood = loadConfig(this.configFile); } catch { /* a test may write a broken config on purpose */ } return this.lastGood; }
  get store() { if (!this._store) { fs.mkdirSync(this.data, { recursive: true }); this._store = new Store(this.data, this.config()); } return this._store; }

  async start({ tick = 500, expectFail = false, port = 0 } = {}) {
    this.output = '';
    const p = spawn(process.execPath, [HUB, 'start', '--port', String(port), '--tick', String(tick)], { env: this.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true });
    this.proc = p;
    p.on('error', () => { /* IPC closed while the hub exits */ });
    if (expectFail) p.expectedExit = true;
    p.stdout.on('data', (d) => { this.output += d; });
    p.stderr.on('data', (d) => { this.output += d; });
    p.exited = new Promise((r) => p.on('exit', (code) => { p.exitCode2 = code; r(code); }));
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const m = this.output.match(/Page: http:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { this.port = Number(m[1]); return this; }
      if (p.exitCode2 !== undefined) { if (expectFail) return this; throw new Error(`hub exited during start (${p.exitCode2}): ${this.output.slice(-800)}`); }
      await sleep(50);
    }
    throw new Error(`hub did not start: ${this.output.slice(-800)}`);
  }

  async stop() {
    const p = this.proc; if (!p) return;
    if (p.exitCode2 !== undefined) { if (!p.expectedExit && p.exitCode2 !== 0) throw new Error(`hub exited unexpectedly (${p.exitCode2}): ${this.output.slice(-600)}`); return; }
    try { p.send('shutdown'); } catch { /* ignore */ }
    const r = await Promise.race([p.exited, sleep(15000).then(() => 'timeout')]);
    if (r === 'timeout') { spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); await p.exited; throw new Error('hub did not stop within 15 s'); }
  }

  hardKill() { const p = this.proc; if (p) p.expectedExit = true; if (p && p.exitCode2 === undefined) { spawnSync('taskkill', ['/PID', String(p.pid), '/F'], { stdio: 'ignore' }); } return p?.exited; }

  async api(method, p, body, headers = {}) {
    const r = await fetch(`http://127.0.0.1:${this.port}${p}`, {
      method, headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Hub': '1', ...headers } : headers, body: body ? JSON.stringify(body) : undefined,
    });
    let data = null; try { data = await r.json(); } catch { /* not json */ }
    return { status: r.status, data };
  }

  cli(args, env = {}) {
    const r = spawnSync(process.execPath, [HUB, ...args], { env: { ...this.env, ...env }, encoding: 'utf8', windowsHide: true, timeout: 60000 });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  }

  add(input) { return this.store.createTask({ assignee: 'claude', ...input, title: input.title || `task ${crypto.randomBytes(2).toString('hex')}` }, 'user'); }
  task(id) { return this.store.task(id); }
  runs(id) { return this.store.all('SELECT * FROM runs WHERE task_id=? ORDER BY id', id); }
  file(runId, name) { try { return fs.readFileSync(path.join(this.data, 'runs', String(runId), name), 'utf8'); } catch { return ''; } }

  async until(fn, ms = 15000, what = 'condition') {
    const t0 = Date.now();
    for (;;) {
      let v; try { v = fn(); } catch (e) { v = false; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error(`timed out after ${ms} ms waiting for ${what}`);
      await sleep(100);
    }
  }

  async status(id, status, ms = 15000) {
    const want = Array.isArray(status) ? status : [status];
    return this.until(() => { const t = this.task(id); return t && want.includes(t.status) ? t : null; }, ms, `task #${id} to be ${want.join('/')} (it is ${this.task(id)?.status})`);
  }

  invariants(opts = {}) {
    const cfg = this.config();
    return checkInvariants(this.data, { limits: cfg.limits, agents: cfg.agents, ...opts });
  }

  close() { this._store?.close(); this._store = null; }
}

export function pct(arr, p) { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; }
