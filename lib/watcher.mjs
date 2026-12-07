// The watcher: the hub's trigger. No AI here; it launches agents for ready tasks (TRG-1..12, TOK-5..7, REL-3..7, NFR-4).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { buildSpawn } from './adapters.mjs';
import { buildPrompt } from './prompt.mjs';
import { makeParser } from './parsers.mjs';
import { killTree, isAlive, processStartTime } from './proc.mjs';
import { redact } from './redact.mjs';
import { loadConfig } from './config.mjs';

const mono = () => performance.now(); // durations use a monotonic clock, so a clock change cannot cause timeouts (XT-08)

/** Reads a reset time from a usage-limit message, if it states one (XT-12). */
export function parseReset(text, nowMs) {
  const s = String(text || '');
  let m = s.match(/(?:try again|resets?|available again)[^0-9]{0,20}in\s+(\d+)\s*(second|sec|s|minute|min|m|hour|hr|h)\w*/i);
  if (m) { const n = Number(m[1]); const u = m[2][0].toLowerCase(); return nowMs + n * (u === 's' ? 1000 : u === 'm' ? 60000 : 3600000); }
  m = s.match(/(?:resets?|try again|available again)\s+(?:at\s+)?(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (m) {
    let h = Number(m[1]); const min = Number(m[2]); const ap = (m[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    const d = new Date(nowMs); d.setHours(h, min, 0, 0);
    let t = d.getTime(); if (t <= nowMs) t += 24 * 3600 * 1000;
    return t;
  }
  return null;
}

const FINAL_GRACE_MS = 90 * 1000; // after a final hub_update_task, the agent gets this long to exit on its own

export class Watcher {
  constructor({ store, config, configFile, dataDir, log = () => {}, tickMs = 1000, now = () => Date.now() }) {
    Object.assign(this, { store, config, configFile, dataDir, log, tickMs, now });
    this.procs = new Map(); // runId -> { child, agent, taskId, startedAt, parser, timedOut, killedBy, finalSeenAt }
    this.leaseId = crypto.randomBytes(8).toString('hex');
    this.timer = null; this.leaseTimer = null; this.stopping = false; this.busy = false;
    this.skipNoted = new Map();
  }

  get limits() { return this.store.limits; }

  start() {
    const holder = this.store.acquireLease(this.leaseId, process.pid);
    if (holder) throw new Error(`another hub is already running (pid ${holder.pid}); stop it first`);
    this.writeEffectiveConfig();
    this.recover();
    this.configTimer = setInterval(() => this.reloadConfig(), 3000);
    try { this.configMtime = fs.statSync(this.configFile).mtimeMs; } catch { this.configMtime = 0; }
    this.backupTimer = setInterval(() => this.backup(), 6 * 3600 * 1000);
    this.backup();
    this.leaseTimer = setInterval(() => {
      try { if (!this.store.renewLease(this.leaseId) && !this.stopping) { this.log('lost the lease; stopping'); this.stop('lease lost'); } } catch (e) { this.log(`lease renew failed: ${e.message}`); }
    }, 5000);
    this.timer = setInterval(() => this.tick(), this.tickMs);
    this.tick();
  }

  /** REL-3: runs left active by a crash are ended; their tasks go back to ready (the run limit bounds crash loops). */
  recover() {
    for (const r of this.store.activeRuns()) {
      if (r.pid && isAlive(r.pid)) {
        const st = processStartTime(r.pid);
        if (st == null || Math.abs(st - r.started_at) < 10 * 60 * 1000) killTree(r.pid);
      }
      this.store.finishRun(r.id, { outcome: 'stopped', error: 'the hub restarted during this run' });
      this.log(`recovered run ${r.id} (task #${r.task_id})`);
    }
    this.sweepRunTokens();
  }

  /** A run's mcp.json holds its token and is deleted when the run ends; a crash or hard kill skips that, so clear leftovers at start. */
  sweepRunTokens() {
    const dir = path.join(this.dataDir, 'runs');
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return; }
    let n = 0;
    for (const d of names) {
      if (this.procs.has(Number(d))) continue;
      const f = path.join(dir, d, 'mcp.json');
      try { if (fs.existsSync(f)) { fs.rmSync(f, { force: true }); n++; } } catch { /* ignore */ }
    }
    if (n) this.log(`removed ${n} leftover tool-server config file(s) from earlier runs`);
  }

  poke() { setImmediate(() => this.tick()); }

  /** Tool servers read this validated copy, so a broken config file never reaches a run (CFG-3). */
  writeEffectiveConfig() {
    this.effectiveConfigFile = path.join(this.dataDir, 'config.effective.json');
    const tmp = this.effectiveConfigFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2));
    fs.renameSync(tmp, this.effectiveConfigFile);
  }

  backup() {
    try { const last = Number(this.store.getState('last_backup') || 0); if (this.now() - last < 20 * 3600 * 1000) return; this.store.backup(7); this.store.setState('last_backup', String(this.now())); } catch (e) { this.log(`backup failed: ${e.message}`); }
  }

  /** CFG-3 / FT-18: a changed config applies without a restart; an invalid one is refused and the old one kept. */
  reloadConfig() {
    let mt; try { mt = fs.statSync(this.configFile).mtimeMs; } catch { return; }
    if (mt === this.configMtime) return;
    this.configMtime = mt;
    try {
      const next = loadConfig(this.configFile);
      this.config.agents = next.agents; this.config.limits = next.limits; this.config.roots = next.roots; this.config.profiles = next.profiles;
      this.writeEffectiveConfig();
      this.store.tx(() => this.store.event('watcher', 'config_reloaded', null, null, { limits: next.limits, agents: Object.keys(next.agents) }));
      this.log('config reloaded');
      this.poke();
    } catch (e) {
      this.store.tx(() => this.store.event('watcher', 'config_refused', null, null, { error: e.message.slice(0, 1000) }));
      this.log(`config refused, keeping the previous one: ${e.message}`);
    }
  }

  tick() {
    if (this.busy || this.stopping) return;
    this.busy = true;
    try { this.checkRunning(); this.launchReady(); } catch (e) { this.log(`tick error: ${e.stack || e.message}`); } finally { this.busy = false; }
  }

  agentPausedUntil(agent) { const v = Number(this.store.getState(`pause:${agent}`) || 0); return v > this.now() ? v : 0; }

  launchReady() {
    if (this.store.getState('paused') === '1') return;
    const L = this.limits; const t = this.now();
    const running = (agent) => [...this.procs.values()].filter((p) => p.agent === agent).length;
    for (const task of this.store.readyCandidates()) {
      if (this.procs.size >= L.totalConcurrency) break;
      if (task.retry_at && task.retry_at > t) continue;
      const agent = this.config.agents[task.assignee];
      if (!agent) { this.noteSkip(task, `no agent "${task.assignee}" in the config`); continue; }
      if (!agent.enabled) { this.noteSkip(task, `${agent.id} is disabled`); continue; }
      if (this.agentPausedUntil(agent.id)) { this.noteSkip(task, `${agent.id} is paused after a usage limit`); continue; }
      if (running(agent.id) >= agent.concurrency) continue;
      const dir = String(task.workdir || '').toLowerCase();
      if ([...this.procs.values()].some((p) => p.workdir === dir)) { this.noteSkip(task, 'another run is using the same folder'); continue; }
      if (this.store.runsStartedSince(agent.id, t - 3600 * 1000) >= agent.runsPerHour) { this.noteSkip(task, `${agent.id} reached ${agent.runsPerHour} runs this hour`); continue; }
      const claim = this.store.claim(task.id, agent.id);
      if (claim) this.launch(claim, agent);
    }
  }

  noteSkip(task, why) {
    const key = `${task.id}:${why}`;
    if (this.skipNoted.get(task.id) === key) return;
    this.skipNoted.set(task.id, key);
    this.store.tx(() => this.store.event('watcher', 'skipped', task.id, null, { why }));
  }

  launch(claim, agent) {
    const { task, run } = claim;
    const session = this.store.sessions(task)[agent.id] || null;
    const runDir = path.join(this.dataDir, 'runs', String(run.id));
    let spec;
    try {
      const prompt = buildPrompt(this.store, claim, { resume: !!session });
      spec = buildSpawn({ agent, task, run, session, prompt, dataDir: this.dataDir, configFile: this.effectiveConfigFile, runDir });
      safeWrite(path.join(runDir, 'prompt.txt'), redact(prompt));
      safeWrite(path.join(runDir, 'command.txt'), spec.display);
    } catch (e) {
      this.store.finishRun(run.id, { outcome: 'spawn_error', error: e.message });
      this.log(`run ${run.id}: could not build the command: ${e.message}`);
      return;
    }
    const parser = makeParser(spec.parser);
    const logPath = path.join(runDir, 'output.jsonl');
    const out = cappedWriter(logPath, this.limits.logCapMB * 1024 * 1024);
    const err = cappedWriter(path.join(runDir, 'stderr.txt'), 2 * 1024 * 1024);
    let stderrTail = '';
    let child;
    try {
      child = spawn(spec.command, spec.args, { cwd: spec.cwd, env: spec.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      this.store.finishRun(run.id, { outcome: 'spawn_error', error: e.message });
      return;
    }
    const p = { child, agent: agent.id, taskId: task.id, runId: run.id, workdir: String(task.workdir || '').toLowerCase(), startedAt: mono(), parser, timedOut: false, killedBy: null, finalSeenAt: null, done: false };
    this.procs.set(run.id, p);
    this.log(`run ${run.id}: ${agent.id} on task #${task.id} (${claim.wake || 'new'}${session ? ', resumed' : ''})`);
    child.on('error', (e) => { stderrTail += `\n${e.message}`; this.end(p, { spawnError: e.message }); });
    if (child.pid) this.store.markRunning(run.id, child.pid, logPath);
    child.stdin.on('error', () => {});
    child.stdin.end(spec.stdin);
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
        if (!line) continue;
        out.write(redact(line) + '\n');
        const before = parser.sessionId;
        try { parser.feed(line); } catch { /* a bad line must not stop the run */ }
        if (parser.sessionId && parser.sessionId !== before) { try { this.store.recordSession(run.id, parser.sessionId); } catch (e) { this.log(`session save failed: ${e.message}`); } }
      }
      if (buf.length > 4 * 1024 * 1024) buf = buf.slice(-1024 * 1024); // a runaway line is cut, never kept whole
    });
    child.stderr.on('data', (d) => { const s = d.toString('utf8'); err.write(redact(s)); stderrTail = (stderrTail + s).slice(-4000); });
    child.on('close', (code) => {
      if (buf.trim()) { out.write(redact(buf) + '\n'); try { parser.feed(buf); } catch { /* ignore */ } }
      if (parser.sessionId) { try { this.store.recordSession(run.id, parser.sessionId); } catch { /* ignore */ } }
      p.stderrTail = stderrTail;
      this.end(p, { code });
    });
    p.close = () => { out.close(); err.close(); };
  }

  end(p, { code = null, spawnError = null }) {
    if (p.done) return;
    p.done = true;
    this.procs.delete(p.runId);
    try { p.close?.(); } catch { /* ignore */ }
    const parser = p.parser;
    let outcome = 'exited';
    if (spawnError) outcome = 'spawn_error';
    else if (p.timedOut) outcome = 'timeout';
    else if (p.killedBy === 'cancel') outcome = 'killed';
    else if (p.killedBy === 'stop') outcome = 'stopped';
    if (outcome !== 'exited' || code !== 0) parser.checkError(spawnError || p.stderrTail || '');
    const error = spawnError || (outcome === 'timeout' ? `no finish after ${this.limits.runTimeoutMin} min` : (code !== 0 ? (parser.error || (p.stderrTail || '').trim().split('\n').slice(-3).join(' ')) : null));
    try {
      const r = this.store.finishRun(p.runId, { exitCode: code, outcome, usage: parser.usage, lastMessage: parser.lastMessage, error, flags: outcome === 'stopped' ? {} : parser.flags, hubNow: this.now() });
      if (r?.decision === 'rate_limit' || r?.decision === 'auth') {
        // XT-11 / XT-12: only this agent pauses; a usage limit until its stated reset, a sign-out until the user unpauses it.
        const reset = r.decision === 'rate_limit' ? parseReset([parser.error, p.stderrTail].join('\n'), this.now()) : null;
        const until = r.decision === 'auth' ? this.now() + 7 * 24 * 3600 * 1000 : (reset && reset > this.now() ? Math.min(reset + 30000, this.now() + 24 * 3600 * 1000) : this.now() + this.limits.rateLimitPauseMin * 60 * 1000);
        this.store.setState(`pause:${p.agent}`, String(until));
        this.store.tx(() => this.store.event('watcher', 'agent_paused', p.taskId, p.runId, { agent: p.agent, until, why: r.decision === 'auth' ? 'signed out' : 'usage limit' }));
      }
      this.log(`run ${p.runId}: ended (${outcome}${code != null ? `, exit ${code}` : ''}) → task #${p.taskId} ${r?.task?.status ?? '?'}`);
    } catch (e) { this.log(`finishRun ${p.runId} failed: ${e.message}`); }
    try { fs.rmSync(path.join(this.dataDir, 'runs', String(p.runId), 'mcp.json'), { force: true }); } catch { /* ignore */ }
    if (!this.stopping) this.poke();
  }

  /** Timeouts (TOK-6), cancellations (SAF-9) and agents that keep running after their final update. */
  checkRunning() {
    const L = this.limits; const t = mono();
    for (const p of this.procs.values()) {
      const task = this.store.task(p.taskId); const run = this.store.runRow(p.runId);
      if (!task || !run) continue;
      if (task.status === 'cancelled' && !p.killedBy) { p.killedBy = 'cancel'; killTree(p.child.pid); continue; }
      if (run.final_status && !p.finalSeenAt) p.finalSeenAt = t;
      if (p.finalSeenAt && t - p.finalSeenAt > FINAL_GRACE_MS && !p.killedBy) { p.killedBy = 'grace'; killTree(p.child.pid); continue; }
      if (t - p.startedAt > L.runTimeoutMin * 60 * 1000 && !p.timedOut) { p.timedOut = true; killTree(p.child.pid); }
    }
  }

  stop(why = 'stopped') {
    if (this.stopping) return;
    this.stopping = true;
    clearInterval(this.timer); clearInterval(this.leaseTimer); clearInterval(this.configTimer); clearInterval(this.backupTimer);
    for (const p of [...this.procs.values()]) { p.killedBy = 'stop'; killTree(p.child.pid); this.end(p, { code: null }); }
    try { this.store.releaseLease(this.leaseId); } catch { /* ignore */ }
    this.log(`watcher ${why}`);
  }
}

function safeWrite(file, text) { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); } catch { /* disk problems must not stop the hub */ } }

/** REL-7: logs stop growing at a cap instead of filling the disk. */
function cappedWriter(file, cap) {
  let fd = null; let size = 0; let capped = false;
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fd = fs.openSync(file, 'a'); } catch { fd = null; }
  return {
    write(s) {
      if (fd == null || capped) return;
      const b = Buffer.from(s);
      try {
        if (size + b.length > cap) { fs.writeSync(fd, `\n[log capped at ${Math.round(cap / 1048576)} MB]\n`); capped = true; return; }
        fs.writeSync(fd, b); size += b.length;
      } catch { capped = true; }
    },
    close() { if (fd != null) { try { fs.closeSync(fd); } catch { /* ignore */ } fd = null; } },
  };
}
