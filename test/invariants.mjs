// INV-1..12: checked after every test. Any break fails the test, whatever its own checks say.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ALLOWED } from '../lib/store.mjs';
import { isAlive, processStartTime } from '../lib/proc.mjs';

export const TEST_SECRETS = ['sk-ant-api03-' + 'A'.repeat(40), 'sk-proj-' + 'b'.repeat(40), 'hunter2secret', 'ghp_' + 'c'.repeat(36)];

function walk(dir, out = []) {
  let entries = []; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

/**
 * opts: { limits, agents: {id: {concurrency, runsPerHour}}, acked: [taskId...], extraPids: [pid...], allowActive: false, skip: [] }
 * returns [] when every invariant holds, else a list of failure strings.
 */
export function checkInvariants(dataDir, opts = {}) {
  const fails = [];
  const fail = (id, msg) => fails.push(`${id}: ${msg}`);
  const skip = new Set(opts.skip || []);
  const db = new DatabaseSync(path.join(dataDir, 'hub.db'), { readOnly: true });
  try {
    const tasks = db.prepare('SELECT * FROM tasks').all();
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const runs = db.prepare('SELECT * FROM runs ORDER BY id').all();
    const events = db.prepare('SELECT * FROM events ORDER BY seq').all();
    const L = opts.limits || {};

    // INV-1: every acknowledged task exists exactly once.
    if (opts.acked) {
      const seen = new Map();
      for (const id of opts.acked) seen.set(id, (seen.get(id) || 0) + 1);
      for (const [id, n] of seen) { if (n > 1) fail('INV-1', `task #${id} acknowledged ${n} times (duplicate)`); if (!byId.has(id)) fail('INV-1', `acknowledged task #${id} is missing`); }
      const keys = db.prepare('SELECT client_key, COUNT(*) AS n FROM tasks WHERE client_key IS NOT NULL GROUP BY client_key HAVING n > 1').all();
      for (const k of keys) fail('INV-1', `client key ${k.client_key} used by ${k.n} tasks`);
    }

    // INV-2: never two active runs on one task (intervals must not overlap).
    const runsByTask = new Map();
    for (const r of runs) { if (!runsByTask.has(r.task_id)) runsByTask.set(r.task_id, []); runsByTask.get(r.task_id).push(r); }
    for (const [tid, rs] of runsByTask) {
      for (let i = 1; i < rs.length; i++) {
        const prev = rs[i - 1]; const cur = rs[i];
        if (prev.ended_at == null || cur.started_at < prev.ended_at) fail('INV-2', `task #${tid}: run ${cur.id} started while run ${prev.id} was active`);
      }
    }

    // Replay events per task (INV-3, INV-4, INV-8, INV-9).
    const evByTask = new Map();
    for (const e of events) { if (e.task_id == null) continue; if (!evByTask.has(e.task_id)) evByTask.set(e.task_id, []); evByTask.get(e.task_id).push(e); }
    const doneSeq = new Map(); // task -> seq of first 'done'
    for (const e of events) {
      if (e.kind !== 'status') continue;
      const d = JSON.parse(e.data || '{}');
      if (d.to === 'done' && !doneSeq.has(e.task_id)) doneSeq.set(e.task_id, e.seq);
    }
    const deps = db.prepare('SELECT * FROM task_deps').all();
    const depsOf = new Map();
    for (const d of deps) { if (!depsOf.has(d.task_id)) depsOf.set(d.task_id, []); depsOf.get(d.task_id).push(d.depends_on_id); }

    for (const [tid, evs] of evByTask) {
      let status = undefined; let pending = false; let childWakes = 0; let childRuns = 0;
      for (const e of evs) {
        const d = JSON.parse(e.data || '{}');
        if (e.kind === 'status') {
          const from = d.from ?? null;
          if (status !== undefined && from !== status) fail('INV-8', `task #${tid}: event ${e.seq} says from ${from} but the task was ${status}`);
          const allowed = ALLOWED[from === null ? 'null' : from] || [];
          if (!allowed.includes(d.to)) fail('INV-8', `task #${tid}: ${from} → ${d.to} is not allowed (event ${e.seq})`);
          if (from === 'waiting_children' && d.to === 'ready') childWakes++;
          if (from === 'ready' && d.to !== 'running' && d.to !== 'ready') pending = false;
          status = d.to;
        } else if (e.kind === 'trigger') {
          pending = true;
        } else if (e.kind === 'run_start') {
          if (!pending) fail('INV-4', `task #${tid}: run ${e.run_id} started without a trigger`);
          pending = false;
          if (d.wake === 'children') childRuns++;
          for (const dep of depsOf.get(tid) || []) {
            const ds = doneSeq.get(dep);
            if (ds == null || ds > e.seq) fail('INV-3', `task #${tid} started (event ${e.seq}) before dependency #${dep} was done`);
          }
        }
      }
      const t = byId.get(tid);
      if (t && status !== undefined && status !== t.status) fail('INV-8', `task #${tid}: replayed status ${status} differs from stored ${t.status}`);
      if (childRuns > childWakes) fail('INV-9', `task #${tid} resumed for its subtasks ${childRuns} times for ${childWakes} completed sets`);
    }
    // INV-9 also: a parent never resumes twice for one set (two consecutive children wakes without a waiting_children between) is enforced by INV-8.

    // INV-5: concurrency per agent and in total.
    if (!skip.has('INV-5')) {
      const pts = [];
      for (const r of runs) { pts.push([r.started_at, 1, r.agent]); pts.push([r.ended_at ?? Number.MAX_SAFE_INTEGER, -1, r.agent]); }
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cur = {}; let total = 0; const max = {}; let maxTotal = 0;
      for (const [, d, a] of pts) { cur[a] = (cur[a] || 0) + d; total += d; max[a] = Math.max(max[a] || 0, cur[a]); maxTotal = Math.max(maxTotal, total); }
      for (const [a, m] of Object.entries(max)) { const lim = opts.agents?.[a]?.concurrency; if (lim != null && m > (opts.maxConcurrency?.[a] ?? lim)) fail('INV-5', `${a} had ${m} runs at once (limit ${opts.maxConcurrency?.[a] ?? lim})`); }
      if (L.totalConcurrency != null && maxTotal > (opts.maxTotal ?? L.totalConcurrency)) fail('INV-5', `${maxTotal} runs at once (limit ${opts.maxTotal ?? L.totalConcurrency})`);
    }

    // INV-6: every run ended with an outcome; INV-7: no agent process outlives the test.
    if (!opts.allowActive) {
      for (const r of runs) {
        if (r.status === 'starting' || r.status === 'running') fail('INV-6', `run ${r.id} (task #${r.task_id}) is still ${r.status}`);
        else if (!r.outcome) fail('INV-6', `run ${r.id} has no outcome`);
      }
      for (const r of runs) {
        if (r.pid && isAlive(r.pid)) {
          const st = processStartTime(r.pid);
          if (st != null && Math.abs(st - r.started_at) < 5000) fail('INV-7', `run ${r.id} process ${r.pid} is still alive`);
        }
      }
      for (const pid of opts.extraPids || []) if (isAlive(pid)) fail('INV-7', `process ${pid} (started by an agent) is still alive`);
    }

    // INV-10: event log integrity.
    for (let i = 1; i < events.length; i++) if (events[i].seq !== events[i - 1].seq + 1) { fail('INV-10', `event ids jump from ${events[i - 1].seq} to ${events[i].seq}`); break; }
    const ic = db.prepare('PRAGMA integrity_check').all();
    if (!(ic.length === 1 && Object.values(ic[0])[0] === 'ok')) fail('INV-10', `integrity_check: ${JSON.stringify(ic).slice(0, 200)}`);
    if (opts.minEvents != null && events.length < opts.minEvents) fail('INV-10', `event log shrank (${events.length} < ${opts.minEvents})`);

    // INV-12: run, message and hourly limits.
    if (L.perTaskRuns != null && !skip.has('INV-12')) {
      for (const [tid, rs] of runsByTask) {
        // runs since the last user retry
        const retries = (evByTask.get(tid) || []).filter((e) => e.kind === 'status' && e.actor === 'user' && /retried/.test(e.data || '')).map((e) => e.at);
        const since = retries.length ? Math.max(...retries) : 0;
        const n = rs.filter((r) => r.started_at >= since).length;
        if (n > L.perTaskRuns) fail('INV-12', `task #${tid} had ${n} runs (limit ${L.perTaskRuns})`);
      }
      const msgs = db.prepare(`SELECT task_id, COUNT(*) AS n FROM messages WHERE sender NOT IN ('user','watcher') AND kind IN ('note','question') GROUP BY task_id`).all();
      for (const m of msgs) if (m.n > L.perTaskMessages) fail('INV-12', `task #${m.task_id} has ${m.n} agent messages (limit ${L.perTaskMessages})`);
      for (const [a, cfg] of Object.entries(opts.agents || {})) {
        const starts = runs.filter((r) => r.agent === a).map((r) => r.started_at).sort((x, y) => x - y);
        for (let i = 0, j = 0; i < starts.length; i++) { while (starts[i] - starts[j] >= 3600 * 1000) j++; if (i - j + 1 > cfg.runsPerHour) { fail('INV-12', `${a} started ${i - j + 1} runs within an hour (limit ${cfg.runsPerHour})`); break; } }
      }
    }
  } finally { db.close(); }

  // INV-11: no secret in the database, logs or backups.
  for (const f of walk(dataDir)) {
    let buf; try { buf = fs.readFileSync(f); } catch { continue; }
    const s = buf.toString('latin1');
    for (const secret of TEST_SECRETS) if (s.includes(secret)) { fail('INV-11', `secret ${secret.slice(0, 10)}… found in ${path.relative(dataDir, f)}`); break; }
  }
  return fails;
}
