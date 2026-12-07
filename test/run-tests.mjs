#!/usr/bin/env node
// Agent Hub test runner. Usage: node test/run-tests.mjs [--full] [--keep] [ID prefixes...]
// Quick sizes by default; --full uses the plan's sizes. Every test also passes INV-1..12.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { Hub, fakeAgents, sleep, pct, ROOT, HERE, FAKE, TMP } from './harness.mjs';
import { TEST_SECRETS } from './invariants.mjs';
import { validateConfig, FORBIDDEN } from '../lib/config.mjs';
import { isAlive } from '../lib/proc.mjs';
import { redact } from '../lib/redact.mjs';
import { parseReset } from '../lib/watcher.mjs';
import { makeParser } from '../lib/parsers.mjs';
import { tomlValue } from '../lib/adapters.mjs';

const argv = process.argv.slice(2);
const FULL = argv.includes('--full');
const KEEP = argv.includes('--keep');
const filters = argv.filter((a) => !a.startsWith('--'));
const N = (quick, full) => (FULL ? full : quick);
const tests = [];
const T = (id, title, fn, inv = {}) => tests.push({ id, title, fn, inv });

class Ctx {
  constructor(test) { this.test = test; this.hubs = []; this.metrics = {}; this.extraPids = []; this.inv = { ...test.inv }; }
  hub(opts) { const h = new Hub(this.test.id, opts); this.hubs.push(h); return h; }
  ok(cond, msg) { if (!cond) throw new Error(msg); }
  eq(a, b, msg) { if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
  metric(k, v) { this.metrics[k] = typeof v === 'number' ? Math.round(v * 10) / 10 : v; }
}

const ev = (h, kind, taskId) => h.store.all(`SELECT * FROM events WHERE kind=?${taskId ? ' AND task_id=?' : ''} ORDER BY seq`, kind, ...(taskId ? [taskId] : []));
const startLatency = (h, id) => { const tr = ev(h, 'trigger', id)[0]; const rs = ev(h, 'run_start', id)[0]; return tr && rs ? rs.at - tr.at : null; };
const pidsAlive = (pids) => pids.filter((p) => isAlive(p));
function loadgen(h, mode, writer, count, extra = '') {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(HERE, 'loadgen.mjs'), mode, h.data, h.configFile, String(writer), String(count), extra], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let out = ''; let err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', () => { try { resolve(JSON.parse(out)); } catch { resolve({ ids: [], lat: [], errors: [err || 'no output'] }); } });
  });
}
function hubRssMB(pid) {
  const r = spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).WorkingSet64`], { encoding: 'utf8', windowsHide: true });
  return Number(r.stdout.trim()) / 1048576;
}

// ======================= Unit =======================
T('UNIT-01', 'config validation, forbidden flags (SEC-06)', async (t) => {
  const base = { agents: { claude: { kind: 'claude' } } };
  validateConfig(base);
  for (const f of FORBIDDEN) {
    let threw = false; try { validateConfig({ agents: { claude: { kind: 'claude', extraArgs: [f] } } }); } catch { threw = true; }
    t.ok(threw, `config with ${f} was accepted`);
    threw = false; try { validateConfig({ agents: { codex: { kind: 'codex', codexConfig: { sandbox_mode: f } } } }); } catch { threw = true; }
    t.ok(threw, `codexConfig with ${f} was accepted`);
  }
  let threw = false; try { validateConfig({ agents: { user: { kind: 'claude' } } }); } catch { threw = true; }
  t.ok(threw, 'agent id "user" accepted');
  threw = false; try { validateConfig({ agents: { claude: { kind: 'claude', permissionMode: 'bypassPermissions' } } }); } catch { threw = true; }
  t.ok(threw, 'bypassPermissions accepted');
});
T('UNIT-02', 'redaction of keys and passwords', async (t) => {
  for (const s of TEST_SECRETS) t.ok(!redact(`x ${s.startsWith('hunter') ? 'password=' + s : s} y`).includes(s), `not redacted: ${s.slice(0, 12)}`);
  const json = JSON.stringify({ a: 'password=hunter2secret', b: 'ok' });
  JSON.parse(redact(json));
  t.ok(redact('a normal sentence about tokens and passwords') === 'a normal sentence about tokens and passwords', 'normal text changed');
});
T('UNIT-03', 'stream parsers and reset times', async (t) => {
  const c = makeParser('claude-stream-json');
  c.feed('{"type":"system","subtype":"init","session_id":"s1"}');
  c.feed('not json');
  c.feed('{"type":"result","subtype":"success","is_error":false,"result":"hi","session_id":"s1","total_cost_usd":0.01,"usage":{"input_tokens":10,"cache_read_input_tokens":5,"output_tokens":3}}');
  t.eq(c.sessionId, 's1', 'claude session'); t.eq(c.usage.in, 15, 'claude tokens in'); t.eq(c.usage.out, 3, 'claude tokens out');
  const x = makeParser('codex-jsonl');
  x.feed('{"type":"thread.started","thread_id":"th1"}');
  x.feed('{"type":"item.completed","item":{"type":"agent_message","text":"done"}}');
  x.feed('{"type":"turn.completed","usage":{"input_tokens":100,"cached_input_tokens":50,"output_tokens":7}}');
  t.eq(x.sessionId, 'th1', 'codex session'); t.eq(x.usage.in, 100, 'codex tokens'); t.eq(x.lastMessage, 'done', 'codex message');
  const r = makeParser('claude-stream-json'); r.checkError('Claude AI usage limit reached. Try again in 5 minutes.'); t.ok(r.flags.rateLimit, 'rate limit not detected');
  const a = makeParser('claude-stream-json'); a.checkError('Invalid API key · Please run /login'); t.ok(a.flags.auth, 'auth not detected');
  const now = Date.parse('2026-12-07T10:00:00'); t.eq(parseReset('Try again in 5 minutes', now), now + 300000, 'reset in 5 min');
  t.ok(parseReset('Your limit resets at 3:15 pm', now) === Date.parse('2026-12-07T15:15:00'), 'reset at 3:15 pm');
  t.eq(tomlValue('C:\\Program Files\\x'), "'C:\\Program Files\\x'", 'toml path');
  t.eq(tomlValue({ A: 'b' }), "{A = 'b'}", 'toml table');
});

// ======================= Functional =======================
T('FT-01', 'CLI task to fake Claude: ready, running, done with result', async (t) => {
  const h = await t.hub().start();
  const r = h.cli(['add', 'Write a haiku', '--to', 'claude', '--do', 'write it', '--scenario', 'ok:100']);
  t.ok(r.code === 0, `hub add failed: ${r.out}`);
  const id = Number(r.out.match(/#(\d+)/)[1]);
  const d = await h.status(id, 'done');
  t.ok(/done by fake claude/.test(d.result), `no result: ${d.result}`);
  t.ok(JSON.parse(d.artifacts)[0].includes('result-'), 'no file in artifacts');
  const lat = startLatency(h, id); t.metric('start_latency_ms', lat); t.ok(lat <= 2000, `start took ${lat} ms`);
  t.ok(h.runs(id)[0].session_id?.startsWith('fake-'), 'session id not saved');
});
T('FT-02', 'page form creates a task that runs', async (t) => {
  const h = await t.hub().start();
  const r = await h.api('POST', '/api/tasks', { title: 'From the page', assignee: 'codex', instructions: 'x', priority: 2, dependsOn: [], scenario: 'ok:100' });
  t.eq(r.status, 200, 'create status');
  await h.status(r.data.id, 'done');
  const d = await h.api('GET', `/api/task/${r.data.id}`);
  t.ok(/fake codex/.test(d.data.task.result), 'result missing on the page API');
});
T('FT-03', 'B waits for A, then runs', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ title: 'A', scenario: 'slow:1500' });
  const b = h.add({ title: 'B', assignee: 'codex', dependsOn: [a.id], scenario: 'ok:50' });
  t.eq(b.status, 'waiting', 'B status at creation');
  await h.status(a.id, 'running');
  t.eq(h.task(b.id).status, 'waiting', 'B while A runs');
  await h.status(b.id, 'done');
});
T('FT-04', 'dependency on an unknown id is refused', async (t) => {
  const h = await t.hub().start();
  const r = await h.api('POST', '/api/tasks', { title: 'x', assignee: 'claude', dependsOn: [99999] });
  t.eq(r.status, 404, 'status'); t.ok(/does not exist/.test(r.data.error), r.data.error);
  const c = h.cli(['add', 'x', '--to', 'claude', '--after', '99999']); t.ok(c.code === 1 && /does not exist/.test(c.out), c.out);
});
T('FT-05', 'cycles refused, nothing changes', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ assignee: 'user' }); const b = h.add({ assignee: 'user', dependsOn: [a.id] }); const c = h.add({ assignee: 'user', dependsOn: [b.id] });
  const r1 = await h.api('POST', `/api/task/${a.id}/deps`, { ids: [b.id] });
  const r2 = await h.api('POST', `/api/task/${a.id}/deps`, { ids: [c.id] });
  const r3 = await h.api('POST', `/api/task/${a.id}/deps`, { ids: [a.id] });
  t.ok(r1.status === 409 && /cycle/.test(r1.data.error), `2-cycle: ${JSON.stringify(r1)}`);
  t.ok(r2.status === 409 && /cycle/.test(r2.data.error), `3-cycle: ${JSON.stringify(r2)}`);
  t.ok(r3.status === 409, 'self dependency accepted');
  t.eq(h.store.depsOf(a.id).length, 0, 'A got dependencies');
});
T('FT-06', 'subtasks fan out and fan in once', async (t) => {
  const h = await t.hub().start();
  const p = h.add({ title: 'Lead', scenario: 'spawn:3:codex' });
  const d = await h.status(p.id, 'done', 30000);
  t.ok(/Combined 3/.test(d.result), d.result);
  const kids = h.store.children(p.id); t.eq(kids.length, 3, 'children'); t.ok(kids.every((k) => k.status === 'done' && k.assignee === 'codex'), 'children not done by codex');
  t.eq(h.runs(p.id).filter((r) => r.wake === 'children').length, 1, 'parent resumes');
});
T('FT-07', 'ask and answer between agents', async (t) => {
  const h = await t.hub().start();
  const p = h.add({ title: 'Asker', scenario: 'ask' });
  await h.status(p.id, 'waiting_answer');
  const d = await h.status(p.id, 'done', 30000);
  t.ok(/42/.test(d.result), d.result);
  const runs = h.runs(p.id); t.eq(runs.length, 2, 'asker runs'); t.eq(runs[1].wake, 'answer', 'wake');
  t.ok(h.file(runs[1].id, 'command.txt').includes(`--resume ${runs[0].session_id}`), 'second run did not resume the session');
  const q = h.store.children(p.id)[0]; t.eq(q.kind, 'question', 'question task'); t.eq(q.assignee, 'codex', 'question assignee');
});
T('FT-08', 'approval granted: agent resumes and finishes', async (t) => {
  const h = await t.hub().start();
  const p = h.add({ title: 'Post it', scenario: 'approve' });
  await h.status(p.id, 'awaiting_approval');
  const s = await h.api('GET', '/api/state'); t.ok(s.data.tasks.find((x) => x.id === p.id).status === 'awaiting_approval', 'not shown on page');
  t.eq((await h.api('POST', `/api/task/${p.id}/approve`, {})).status, 200, 'approve');
  const d = await h.status(p.id, 'done'); t.ok(/Posted/.test(d.result), d.result);
});
T('FT-08b', 'approve all: approves only what the user saw, skips the rest', async (t) => {
  const h = await t.hub().start();
  const [a, b, c] = [1, 2, 3].map((i) => h.add({ title: `Post ${i}`, scenario: 'approve' }));
  for (const x of [a, b, c]) await h.status(x.id, 'awaiting_approval');
  const seen = (await h.api('GET', '/api/state')).data.tasks;
  const reason = (id) => seen.find((x) => x.id === id).status_reason;
  t.ok(reason(a.id), 'approval text shown');
  const r = await h.api('POST', '/api/tasks/approve', { items: [
    { id: a.id, reason: reason(a.id) },
    { id: b.id, reason: 'something the user never saw' },
    { id: c.id, reason: reason(c.id) },
    { id: c.id, reason: reason(c.id) },
    { id: 999, reason: 'x' },
    { id: b.id },
  ] });
  t.eq(r.status, 200, 'bulk approve');
  t.eq(JSON.stringify(r.data.approved), JSON.stringify([a.id, c.id]), 'approved exactly the matching ones');
  t.eq(r.data.skipped.length, 4, `skipped: ${JSON.stringify(r.data.skipped)}`);
  t.ok(/changed since you looked/.test(r.data.skipped[0].reason), 'changed text refused');
  t.eq(h.task(b.id).status, 'awaiting_approval', 'b still waits for the user');
  for (const x of [a, c]) { const d = await h.status(x.id, 'done'); t.ok(/Posted/.test(d.result), d.result); }
  t.eq((await h.api('POST', '/api/tasks/approve', { items: [] })).status, 409, 'empty list refused');
  const noHdr = await fetch(`http://127.0.0.1:${h.port}/api/tasks/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ id: b.id, reason: reason(b.id) }] }) });
  t.eq(noHdr.status, 403, 'header-less bulk approve refused');
  t.eq(h.task(b.id).status, 'awaiting_approval', 'b untouched');
});
T('FT-09', 'approval rejected: agent ends without acting', async (t) => {
  const h = await t.hub().start();
  const p = h.add({ title: 'Post it', scenario: 'approve' });
  await h.status(p.id, 'awaiting_approval');
  await h.api('POST', `/api/task/${p.id}/reject`, { note: 'not yet' });
  const d = await h.status(p.id, 'done'); t.ok(/Not posted/.test(d.result), d.result);
});
T('FT-10', 'cancel a running task: tree gone in 3 s, dependants blocked', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ title: 'A', scenario: 'slow:30000' }); const b = h.add({ title: 'B', assignee: 'codex', dependsOn: [a.id] });
  await h.until(() => h.runs(a.id)[0]?.pid, 10000, 'pid');
  const pid = h.runs(a.id)[0].pid; const t0 = Date.now();
  await h.api('POST', `/api/task/${a.id}/cancel`, {});
  await h.until(() => !isAlive(pid), 3000, 'process to end');
  t.metric('kill_ms', Date.now() - t0);
  t.eq(h.task(a.id).status, 'cancelled', 'A'); const bb = h.task(b.id); t.eq(bb.status, 'blocked', 'B'); t.ok(bb.status_reason.includes(`#${a.id}`), bb.status_reason);
});
T('FT-11', 'retry: automatic after a failure, and by the user', async (t) => {
  const h = await t.hub({ limits: { maxAttempts: 3 } }).start();
  const a = h.add({ scenario: 'crash-once' });
  await h.status(a.id, 'done', 20000);
  const ra = h.runs(a.id); t.eq(ra.length, 2, 'runs'); t.eq(ra[1].wake, 'retry', 'wake'); t.eq(h.task(a.id).attempts, 1, 'attempts');
  const b = h.add({ scenario: 'crash' });
  await h.until(() => h.task(b.id).status === 'needs_user', 20000, 'needs_user');
  t.eq(h.task(b.id).attempts, 3, 'attempts before needs_user');
  await h.api('POST', `/api/task/${b.id}/retry`, {});
  await h.until(() => h.runs(b.id).length === 4, 10000, 'a new run');
});
T('FT-12', 'reassign a ready task to Codex', async (t) => {
  const h = await t.hub().start();
  await h.api('POST', '/api/hub/pause', {});
  const a = h.add({ scenario: 'ok:50' });
  t.eq((await h.api('POST', `/api/task/${a.id}/reassign`, { agent: 'codex' })).status, 200, 'reassign');
  await h.api('POST', '/api/hub/resume', {});
  await h.status(a.id, 'done'); t.eq(h.runs(a.id)[0].agent, 'codex', 'agent');
});
T('FT-13', 'priority 1 starts before an older priority 3', async (t) => {
  const h = await t.hub({ limits: { totalConcurrency: 1 }, agents: fakeAgents({ claude: { concurrency: 1 } }) }).start();
  await h.api('POST', '/api/hub/pause', {});
  const low = h.add({ priority: 3, scenario: 'ok:50' }); const high = h.add({ priority: 1, scenario: 'ok:50' });
  await h.api('POST', '/api/hub/resume', {});
  await h.status(low.id, 'done', 20000);
  t.ok(h.runs(high.id)[0].started_at <= h.runs(low.id)[0].started_at, 'low priority ran first');
});
T('FT-14', 'results passed downstream: summary and files, trimmed', async (t) => {
  const h = await t.hub().start();
  const a1 = h.add({ title: 'A1', scenario: 'ok:50' }); const a2 = h.add({ title: 'A2', assignee: 'codex', scenario: 'big-result' });
  const b = h.add({ title: 'B', dependsOn: [a1.id, a2.id], scenario: 'ok:50' });
  await h.status(b.id, 'done', 20000);
  const p = h.file(h.runs(b.id)[0].id, 'prompt.txt');
  t.ok(p.includes(`result-${h.runs(a1.id)[0].id}.txt`), 'file path of A1 missing');
  t.ok(p.includes('word0') && !p.includes('word400') && p.includes('trimmed'), 'A2 result not trimmed');
  t.ok(!p.includes('working line'), 'transcript leaked into the prompt');
});
T('FT-15', 'prompt over 6 KB is trimmed with a note', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ instructions: 'Instruction text. '.repeat(1200), scenario: 'ok:50' });
  await h.status(a.id, 'done');
  const p = h.file(h.runs(a.id)[0].id, 'prompt.txt');
  t.metric('prompt_bytes', Buffer.byteLength(p)); t.ok(Buffer.byteLength(p) <= 6144, `prompt is ${Buffer.byteLength(p)} bytes`); t.ok(/cut to fit/.test(p), 'no trim note');
});
T('FT-16', 'second run receives the saved session id', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'approve' });
  await h.status(a.id, 'awaiting_approval'); await h.api('POST', `/api/task/${a.id}/approve`, {});
  await h.status(a.id, 'done');
  const [r1, r2] = h.runs(a.id);
  t.ok(h.file(r2.id, 'command.txt').includes(`--resume ${r1.session_id}`), 'no --resume'); t.ok(h.file(r2.id, 'output.jsonl').includes(`resumed ${r1.session_id}`), 'fake agent did not get it');
  t.ok(!h.file(r2.id, 'prompt.txt').includes('How to work:'), 'resumed prompt repeated the full rules');
});
T('FT-17', 'hub status, show and tail match the database', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'ok:50' }); await h.status(a.id, 'done');
  const s = h.cli(['status']); t.ok(/hub running/.test(s.out) && /done 1/.test(s.out), s.out);
  const sh = h.cli(['show', String(a.id)]); t.ok(sh.out.includes('done by fake claude'), sh.out);
  const tl = h.cli(['tail', String(a.id)]); t.ok(tl.out.includes('fake claude on task'), tl.out);
});
T('FT-18', 'limits change without restart; invalid config refused', async (t) => {
  const h = await t.hub().start();
  const c = JSON.parse(JSON.stringify(h.cfg)); c.agents.claude.concurrency = 1; c.limits.perTaskRuns = 3;
  h.writeConfig(c);
  await h.until(() => ev(h, 'config_reloaded').length, 8000, 'reload');
  const bad = JSON.parse(JSON.stringify(c)); bad.agents.claude.extraArgs = ['--dangerously-skip-permissions'];
  h.writeConfig(bad);
  await h.until(() => ev(h, 'config_refused').length, 8000, 'refusal');
  const a = h.add({ scenario: 'ok:50' }); await h.status(a.id, 'done');
  t.ok(!h.file(h.runs(a.id)[0].id, 'command.txt').includes('dangerously'), 'invalid config was applied');
  h.writeConfig(c);
});
T('FT-20', 'folder with spaces and non-ASCII characters', async (t) => {
  const h0 = new Hub('FT-20'); const root = path.join(h0.dir, 'my work é中文'); fs.mkdirSync(root, { recursive: true });
  const h = t.hub({ roots: [root] }); await h.start();
  const a = h.add({ scenario: 'ok:50', workdir: path.join(root, 'job one') });
  const d = await h.status(a.id, 'done');
  t.ok(fs.existsSync(JSON.parse(d.artifacts)[0]), 'file not written');
});
T('FT-21', 'hub_read_log reads the other agent\'s live run', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ title: 'Long', assignee: 'codex', scenario: 'slow:4000' });
  await h.status(a.id, 'running');
  const b = h.add({ title: 'Reader', parentId: a.id, scenario: `read-log:${a.id}` });
  const d = await h.status(b.id, 'done');
  t.ok(/fake codex on task/.test(d.result) && /Run \d+ of task/.test(d.result), d.result);
});
T('FT-22', 'third agent with the plain-text parser', async (t) => {
  const h = t.hub({ agents: fakeAgents({ gen: { kind: 'generic', command: process.execPath, args: [FAKE, '--mcp-config', '{mcpConfig}'], parser: 'plain-text', concurrency: 1, runsPerHour: 100 } }) });
  await h.start();
  const a = h.add({ assignee: 'gen', scenario: 'ok:50' }); const d = await h.status(a.id, 'done'); t.ok(/fake gen/.test(d.result), d.result);
});
T('FT-23', 'no npm install needed', async (t) => {
  t.ok(!fs.existsSync(path.join(ROOT, 'node_modules')), 'node_modules exists');
  const pj = path.join(ROOT, 'package.json');
  if (fs.existsSync(pj)) { const j = JSON.parse(fs.readFileSync(pj, 'utf8')); t.ok(!j.dependencies || !Object.keys(j.dependencies).length, 'package.json has dependencies'); }
});
T('FT-24', 'agent env (CLAUDE_CONFIG_DIR) reaches the agent only', async (t) => {
  const h = t.hub({ agents: fakeAgents({ claude: { env: { CLAUDE_CONFIG_DIR: 'X:\\fake-profile' } } }) }); await h.start();
  const a = h.add({ scenario: 'env:CLAUDE_CONFIG_DIR' }); const d = await h.status(a.id, 'done');
  t.ok(d.result.includes('X:\\fake-profile'), d.result); t.ok(/HUB_AGENT_RUN=\d+/.test(d.result), 'HUB_AGENT_RUN not set');
  const b = h.add({ assignee: 'codex', scenario: 'env:CLAUDE_CONFIG_DIR' }); const e = await h.status(b.id, 'done');
  t.ok(!e.result.includes('X:\\fake-profile'), 'leaked into the other agent');
});
T('FT-25', 'failed dependency blocks dependants, naming it', async (t) => {
  const h = await t.hub({ limits: { maxAttempts: 1 } }).start();
  const a = h.add({ scenario: 'crash' }); const b = h.add({ dependsOn: [a.id] }); const c = h.add({ assignee: 'codex', dependsOn: [a.id] });
  await h.status(a.id, 'needs_user', 15000);
  for (const x of [b, c]) { const tt = h.task(x.id); t.eq(tt.status, 'blocked', `#${x.id}`); t.ok(tt.status_reason.includes(`#${a.id}`), tt.status_reason); t.eq(h.runs(x.id).length, 0, 'dependant ran'); }
});

// ======================= Triggers =======================
T('TT-02', 'non-triggers start nothing (TB-02)', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'ok:50' }); await h.status(a.id, 'done');
  const u = h.add({ assignee: 'user' }); const c = h.add({ assignee: 'user' }); await h.api('POST', `/api/task/${c.id}/cancel`, {});
  const before = h.store.get('SELECT COUNT(*) AS n FROM runs').n;
  for (let i = 0; i < N(300, 1000); i++) { await h.api('GET', i % 2 ? '/api/state' : `/api/task/${a.id}`); }
  h.cli(['show', String(a.id)]); h.cli(['list']); h.cli(['status']);
  t.eq((await h.api('POST', `/api/task/${c.id}/message`, { text: 'hello' })).status, 409, 'message to cancelled task');
  await h.api('POST', `/api/task/${u.id}/message`, { text: 'note to self' });
  await sleep(N(5000, 60000));
  t.eq(h.store.get('SELECT COUNT(*) AS n FROM runs').n, before, 'runs started');
});
T('TT-03', 'write-to-start latency', async (t) => {
  const h = await t.hub().start();
  const ids = [];
  for (let i = 0; i < N(20, 200); i++) { ids.push(h.add({ scenario: 'ok:20', assignee: i % 2 ? 'codex' : 'claude' }).id); await sleep(N(700, 3000)); }
  for (const id of ids) await h.status(id, 'done');
  const lat = ids.map((id) => startLatency(h, id));
  t.metric('p95_ms', pct(lat, 95)); t.metric('max_ms', Math.max(...lat));
  t.ok(pct(lat, 95) <= 2000 && Math.max(...lat) <= 5000, `p95 ${pct(lat, 95)} max ${Math.max(...lat)}`);
});
T('TT-04', '5 messages during a run cause one resume carrying all 5', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'slow:2500' });
  await h.status(a.id, 'running');
  for (let i = 1; i <= 5; i++) await h.api('POST', `/api/task/${a.id}/message`, { text: `update ${i}` });
  await h.until(() => h.runs(a.id).length === 2 && h.task(a.id).status === 'done', 20000, 'second run done');
  const r2 = h.runs(a.id)[1]; t.eq(r2.wake, 'message', 'wake');
  const p = h.file(r2.id, 'prompt.txt'); for (let i = 1; i <= 5; i++) t.ok(p.includes(`update ${i}`), `message ${i} missing`);
  await sleep(2000); t.eq(h.runs(a.id).length, 2, 'extra runs');
});
T('TT-06', 'scheduled task starts on time', async (t) => {
  const h = await t.hub().start();
  const at = Date.now() + 4000;
  const a = h.store.createTask({ title: 'later', assignee: 'claude', scenario: 'ok:20', startAt: at }, 'user');
  await h.status(a.id, 'done', 15000);
  const s = h.runs(a.id)[0].started_at; t.metric('delay_ms', s - at); t.ok(s >= at && s - at <= 2000, `started ${s - at} ms after its time`);
});
T('TT-07', 'tasks made while the hub is off all run on start', async (t) => {
  const h = t.hub();
  const ids = []; for (let i = 0; i < N(30, 50); i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'ok:30' }).id);
  await h.start();
  for (const id of ids) await h.status(id, 'done', 60000);
});

// ======================= Concurrency and races =======================
T('CT-01', 'two hubs started together: one holds the lease', async (t) => {
  const h = t.hub();
  for (let i = 0; i < N(8, 100); i++) {
    const a = new Hub('CT-01x'); Object.assign(a, { dir: h.dir, data: h.data, configFile: h.configFile, env: h.env, cfg: h.cfg });
    const b = new Hub('CT-01y'); Object.assign(b, { dir: h.dir, data: h.data, configFile: h.configFile, env: h.env, cfg: h.cfg });
    const [ra, rb] = await Promise.allSettled([a.start({ expectFail: true }), b.start({ expectFail: true })]);
    const up = [a, b].filter((x) => x.port && x.proc.exitCode2 === undefined);
    t.eq(up.length, 1, `trial ${i}: hubs running`);
    const loser = up[0] === a ? b : a; await loser.proc.exited;
    t.ok(/another hub is already running|already in use/.test(loser.output), `trial ${i}: loser said ${loser.output.slice(-200)}`);
    await up[0].stop();
    void ra; void rb;
  }
});
T('CT-02', 'hard-killed lease holder is taken over after expiry', async (t) => {
  const h = await t.hub().start();
  await h.hardKill();
  const h2 = new Hub('CT-02b'); Object.assign(h2, { dir: h.dir, data: h.data, configFile: h.configFile, env: h.env, cfg: h.cfg }); t.hubs.push(h2);
  const t0 = Date.now(); let ok = false;
  while (Date.now() - t0 < 30000) { const x = await h2.start({ expectFail: true }); if (x.port) { ok = true; break; } await sleep(1000); }
  t.ok(ok, 'second hub never took over'); t.metric('takeover_ms', Date.now() - t0);
  const a = h2.add({ scenario: 'ok:20' }); await h2.status(a.id, 'done');
});
T('CT-03', 'two dependencies finish together: C starts once', async (t) => {
  const h = await t.hub().start();
  for (let i = 0; i < N(25, 500); i++) {
    const a = h.add({ assignee: 'user' }); const b = h.add({ assignee: 'user' });
    const c = h.add({ dependsOn: [a.id, b.id], scenario: 'ok:10' });
    const at = Date.now() + 400;
    await Promise.all([loadgen(h, 'done', 1, at, String(a.id)), loadgen(h, 'done', 2, at, String(b.id))]);
    await h.status(c.id, 'done', 15000);
    t.eq(h.runs(c.id).length, 1, `trial ${i}: runs of C`);
  }
});
T('CT-04', 'many subtasks finish together: parent resumes once', async (t) => {
  const h = await t.hub({ limits: { maxChildren: 30 } }).start();
  for (let i = 0; i < N(3, 200); i++) {
    const p = h.add({ scenario: 'spawn:30:user' });
    await h.status(p.id, 'waiting_children', 20000);
    const kids = h.store.children(p.id).map((k) => k.id);
    const at = Date.now() + 500;
    await Promise.all([0, 1, 2].map((w) => loadgen(h, 'done', w, at, kids.slice(w * 10, w * 10 + 10).join(','))));
    await h.status(p.id, 'done', 20000);
    t.eq(h.runs(p.id).filter((r) => r.wake === 'children').length, 1, `trial ${i}: resumes`);
  }
});
T('CT-05', 'cancel at the moment of claim', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 4 }, codex: { concurrency: 4 } }), limits: { totalConcurrency: 8 } }).start();
  const ids = [];
  for (let i = 0; i < N(20, 500); i++) {
    const a = h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'slow:5000' }); ids.push(a.id);
    setTimeout(() => h.api('POST', `/api/task/${a.id}/cancel`, {}), Math.random() * 1500);
    await sleep(80);
  }
  await sleep(2000);
  for (const id of ids) await h.status(id, 'cancelled', 10000);
  await h.until(() => !h.store.activeRuns().length, 10000, 'no active runs');
});
T('CT-06', 'approve from two tabs at once: one decision', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'approve' }); await h.status(a.id, 'awaiting_approval');
  const rs = await Promise.all([h.api('POST', `/api/task/${a.id}/approve`, {}), h.api('POST', `/api/task/${a.id}/approve`, {})]);
  t.eq(rs.map((r) => r.status).sort().join(','), '200,409', 'statuses');
  await h.status(a.id, 'done');
  t.eq(h.store.get(`SELECT COUNT(*) AS n FROM approvals WHERE task_id=? AND status='approved'`, a.id).n, 1, 'approvals'); t.eq(h.runs(a.id).length, 2, 'runs');
});
T('CT-07', 'tasks sharing one folder never run at once', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 4 }, codex: { concurrency: 4 } }) }).start();
  const dir = path.join(h.work, 'shared');
  const ids = []; for (let i = 0; i < 8; i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', workdir: dir, scenario: 'ok:200' }).id);
  for (const id of ids) await h.status(id, 'done', 40000);
  const runs = ids.map((id) => h.runs(id)[0]).sort((x, y) => x.started_at - y.started_at);
  for (let i = 1; i < runs.length; i++) t.ok(runs[i].started_at >= runs[i - 1].ended_at, `runs ${runs[i - 1].id} and ${runs[i].id} overlapped`);
});
T('CT-08', 'same idempotency key three times: one task', async (t) => {
  const h = await t.hub().start();
  const p = h.add({ scenario: 'dup-key' }); await h.status(p.id, 'done', 20000);
  t.eq(h.store.children(p.id).length, 1, 'children');
});
T('CT-09', 'many writers to one task: none lost, order kept', async (t) => {
  const h = await t.hub().start();
  const u = h.add({ assignee: 'user' });
  const outs = await Promise.all([1, 2, 3].map((w) => loadgen(h, 'message', w, N(100, 300), String(u.id))));
  t.ok(outs.every((o) => !o.errors.length), JSON.stringify(outs.map((o) => o.errors.slice(0, 2))));
  const msgs = h.store.all('SELECT body FROM messages WHERE task_id=? ORDER BY id', u.id).map((m) => m.body);
  t.eq(msgs.length, 3 * N(100, 300), 'messages');
  for (const w of [1, 2, 3]) { const mine = msgs.filter((m) => m.startsWith(`writer ${w} `)).map((m) => Number(m.split(' ').pop())); t.ok(mine.every((v, i) => v === i), `writer ${w} order`); }
});

// ======================= Stress =======================
T('ST-01', 'write burst from parallel writers', async (t) => {
  const h = await t.hub().start();
  const W = N(10, 20); const per = N(300, 1000);
  const outs = await Promise.all(Array.from({ length: W }, (_, w) => loadgen(h, 'create', w, per)));
  const ids = outs.flatMap((o) => o.ids); const errs = outs.flatMap((o) => o.errors); const lat = outs.flatMap((o) => o.lat);
  t.metric('writes', ids.length); t.metric('p99_ms', pct(lat, 99)); t.metric('errors', errs.length);
  t.eq(errs.length, 0, `errors: ${errs.slice(0, 3)}`); t.eq(new Set(ids).size, W * per, 'unique tasks');
  t.inv.acked = ids;
  t.ok(pct(lat, 99) <= 200, `p99 ${pct(lat, 99)} ms`);
});
function randomDag(h, n, scen) {
  const ids = [];
  for (let i = 0; i < n; i++) {
    const deps = []; for (let k = 0; k < 2 && ids.length; k++) if (Math.random() < 0.7) deps.push(ids[Math.floor(Math.random() * ids.length)]);
    ids.push(h.add({ assignee: Math.random() < 0.5 ? 'claude' : 'codex', dependsOn: [...new Set(deps)], scenario: scen }).id);
  }
  return ids;
}
T('ST-03', 'large random dependency graph', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 4 }, codex: { concurrency: 4 } }), limits: { totalConcurrency: 8 } }).start({ tick: 250 });
  const t0 = Date.now();
  const ids = randomDag(h, N(120, 2000), 'ok:50-300');
  for (const id of ids) await h.status(id, 'done', 600000);
  t.metric('tasks', ids.length); t.metric('seconds', (Date.now() - t0) / 1000);
  for (const id of ids) t.eq(h.runs(id).length, 1, `runs of #${id}`);
});
T('ST-04', 'wide fan-out and fan-in', async (t) => {
  const k = N(20, 200);
  const h = await t.hub({ limits: { maxChildren: k, totalConcurrency: 8 }, agents: fakeAgents({ claude: { concurrency: 4 }, codex: { concurrency: 4 } }) }).start({ tick: 250 });
  const p = h.add({ scenario: `spawn:${k}:codex:spawn/5/claude` });
  await h.status(p.id, 'done', 900000);
  const all = h.store.all('SELECT * FROM tasks WHERE root_id=?', p.id);
  t.eq(all.length, 1 + k + k * 5, 'tasks'); t.ok(all.every((x) => x.status === 'done'), 'not all done');
  for (const x of all.filter((y) => y.depth < 2)) t.eq(h.runs(x.id).filter((r) => r.wake === 'children').length, 1, `#${x.id} resumes`);
});
T('ST-05', 'deep chain runs in order', async (t) => {
  const h = await t.hub().start();
  const ids = []; for (let i = 0; i < N(30, 200); i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', dependsOn: ids.length ? [ids[ids.length - 1]] : [], scenario: 'ok:50' }).id);
  await h.status(ids[ids.length - 1], 'done', 600000);
  const lat = []; for (let i = 1; i < ids.length; i++) lat.push(h.runs(ids[i])[0].started_at - h.runs(ids[i - 1])[0].ended_at);
  t.metric('step_p95_ms', pct(lat, 95)); t.ok(pct(lat, 95) <= 2000, `p95 ${pct(lat, 95)}`);
});
T('ST-06', 'limit pressure and a raise mid-test', async (t) => {
  const h = await t.hub({ limits: { totalConcurrency: 8 } }).start();
  const ids = []; for (let i = 0; i < N(40, 500); i++) ids.push(h.add({ scenario: 'slow:1500' }).id);
  await sleep(3000);
  const c = JSON.parse(JSON.stringify(h.cfg)); c.agents.claude.concurrency = 6; h.writeConfig(c);
  const t0 = Date.now();
  await h.until(() => h.store.activeRuns().filter((r) => r.agent === 'claude').length >= 6, 8000, '6 running');
  t.metric('raise_ms', Date.now() - t0); t.ok(Date.now() - t0 <= 5000, 'too slow to apply');
  for (const id of ids) await h.status(id, 'done', 600000);
  t.inv.maxConcurrency = { claude: 6 };
});
T('ST-07', 'log flood is capped and does not slow other runs', async (t) => {
  const h = await t.hub({ limits: { logCapMB: 5 } }).start();
  const f = [h.add({ scenario: `flood:${N(30, 50)}` }), h.add({ assignee: 'codex', scenario: `flood:${N(30, 50)}` })];
  await h.until(() => f.every((x) => h.task(x.id).status === 'running'), 10000, 'floods running');
  const t0 = Date.now(); const o = h.add({ scenario: 'ok:20' });
  await h.status(o.id, 'done', 30000); t.metric('other_run_ms', Date.now() - t0);
  const rss = hubRssMB(h.proc.pid); t.metric('hub_rss_mb', rss); t.ok(rss < 300, `hub uses ${rss} MB`);
  for (const x of f) await h.status(x.id, 'done', 120000);
  for (const x of f) {
    const file = path.join(h.data, 'runs', String(h.runs(x.id)[0].id), 'output.jsonl'); const sz = fs.statSync(file).size;
    t.ok(sz <= 5 * 1048576 + 4096, `log is ${sz} bytes`); t.ok(fs.readFileSync(file, 'utf8').includes('[log capped at 5 MB]'), 'flood never reached the cap');
  }
});
T('ST-08', 'message storm on one task', async (t) => {
  const h = await t.hub().start();
  const u = h.add({ assignee: 'user' });
  await Promise.all([1, 2, 3, 4].map((w) => loadgen(h, 'message', w, N(500, 2500), String(u.id))));
  const t0 = performance.now(); const d = h.store.taskDetail(u.id); const q = performance.now() - t0;
  t.metric('detail_ms', q); t.ok(q < 200, `${q} ms`); t.eq(d.messages.length, 200, 'page shows latest 200');
  t.eq(h.store.get('SELECT COUNT(*) AS n FROM runs').n, 0, 'runs');
});
T('ST-09', 'capacity: big database stays fast', async (t) => {
  const h = t.hub(); const s = h.store;
  const nt = N(10000, 10000); const nm = N(100000, 100000); const ne = N(300000, 1000000);
  s.tx(() => {
    const it = s.db.prepare(`INSERT INTO tasks (root_id, title, assignee, status, created_by, created_at, updated_at, workdir) VALUES (?, ?, 'user', 'done', 'user', ?, ?, ?)`);
    for (let i = 1; i <= nt; i++) it.run(i, `task ${i}`, Date.now(), Date.now(), h.work);
    const im = s.db.prepare(`INSERT INTO messages (task_id, sender, recipient, kind, body, created_at) VALUES (?, 'user', 'claude', 'note', ?, ?)`);
    for (let i = 0; i < nm; i++) im.run(1 + (i % nt), `message ${i}`, Date.now());
    const ie = s.db.prepare(`INSERT INTO events (at, actor, kind, task_id, data) VALUES (?, 'user', 'note', ?, '{}')`);
    for (let i = 0; i < ne; i++) ie.run(Date.now(), 1 + (i % nt));
  });
  await h.start();
  let t0 = performance.now(); s.listTasks({ limit: 400 }); const q = performance.now() - t0;
  t0 = performance.now(); const r = await h.api('GET', '/api/state'); const st = performance.now() - t0;
  t0 = performance.now(); s.taskDetail(5); const dq = performance.now() - t0;
  t.metric('board_ms', q); t.metric('state_ms', st); t.metric('detail_ms', dq);
  t.eq(r.status, 200, 'state'); t.ok(q < 200 && dq < 200, `board ${q} detail ${dq}`); t.ok(st < 2000, `page state ${st} ms`);
  t.inv.skip = ['INV-8', 'INV-10'];
});
T('ST-11', 'huge inputs refused or trimmed', async (t) => {
  const h = await t.hub().start();
  const big = 'x'.repeat(1024 * 1024);
  const r1 = await h.api('POST', '/api/tasks', { title: 't', assignee: 'claude', instructions: big });
  t.ok(r1.status >= 400 && /too (long|large)/.test(r1.data?.error || ''), `1 MB instructions: ${r1.status} ${r1.data?.error}`);
  const u = h.add({ assignee: 'user' });
  const r2 = await h.api('POST', `/api/task/${u.id}/message`, { text: big });
  t.ok(r2.status >= 400, `1 MB message: ${r2.status}`);
  const bigFile = path.join(h.dir, 'big.txt'); fs.writeFileSync(bigFile, 'y'.repeat(70000));
  const c = h.cli(['add', 'x', '--to', 'claude', '--file', bigFile]); t.ok(c.code === 1 && /too long/.test(c.out), `CLI accepted 70 KB: ${c.out}`);
  const a = h.add({ scenario: 'big-result' }); const d = await h.status(a.id, 'done');
  t.ok(d.result.split(' ').length === 10000, 'full result not kept');
  t.ok(h.proc.exitCode2 === undefined, 'hub crashed');
});
T('ST-12', 'process churn leaves nothing behind', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 3 }, codex: { concurrency: 3 } }) }).start({ tick: 250 });
  const ids = []; for (let i = 0; i < N(100, 5000); i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'ok:20' }).id);
  for (const id of ids) await h.status(id, 'done', 600000);
  const left = fs.readdirSync(path.join(h.data, 'runs')).filter((d) => fs.existsSync(path.join(h.data, 'runs', d, 'mcp.json')));
  t.eq(left.length, 0, 'mcp.json files with tokens left behind');
});

// ======================= Chaos =======================
T('XT-01', 'hub hard-killed repeatedly during a graph', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 3 }, codex: { concurrency: 3 } }) }).start({ tick: 250 });
  const ids = randomDag(h, N(60, 2000), 'ok:100-600');
  for (let k = 0; k < N(5, 200); k++) {
    await sleep(500 + Math.random() * 1500);
    await h.hardKill();
    await sleep(N(21000, 21000)); // the lease expires after 20 s
    await h.start({ tick: 250 });
  }
  for (const id of ids) await h.status(id, 'done', 600000);
}, { skip: ['INV-12'] });
T('XT-02', 'agent killed mid-run is retried', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'slow:4000' });
  await h.until(() => h.runs(a.id)[0]?.pid, 10000, 'pid');
  spawnSync('taskkill', ['/PID', String(h.runs(a.id)[0].pid), '/T', '/F'], { stdio: 'ignore' });
  await h.status(a.id, 'done', 30000);
  t.eq(h.runs(a.id).length, 2, 'runs'); t.eq(h.task(a.id).attempts, 1, 'attempts');
});
T('XT-03', 'tool server killed: run fails, never hangs', async (t) => {
  const h = await t.hub({ limits: { maxAttempts: 1 } }).start();
  const a = h.add({ scenario: 'kill-tools' });
  await h.status(a.id, 'needs_user', 15000);
});
T('XT-04', 'power cut during a write burst', async (t) => {
  const h = await t.hub().start();
  const work = [h.add({ scenario: 'slow:3000' }), h.add({ assignee: 'codex', scenario: 'slow:3000' })];
  const burst = Promise.all([1, 2].map((w) => loadgen(h, 'create', w, N(1500, 5000))));
  await sleep(700);
  spawnSync('taskkill', ['/PID', String(h.proc.pid), '/T', '/F'], { stdio: 'ignore' }); await h.proc.exited;
  const outs = await burst; t.inv.acked = outs.flatMap((o) => o.ids);
  await sleep(21000);
  await h.start();
  for (const w of work) await h.status(w.id, 'done', 30000);
});
T('XT-05', 'a long outside read does not block writes', async (t) => {
  const h = await t.hub().start();
  const reader = spawn(process.execPath, ['-e', `const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(${JSON.stringify(path.join(h.data, 'hub.db'))});d.exec('BEGIN');d.prepare('SELECT COUNT(*) FROM tasks').get();setTimeout(()=>{d.exec('COMMIT');},8000)`], { stdio: 'ignore' });
  await sleep(500);
  const lat = []; for (let i = 0; i < 20; i++) { const t0 = Date.now(); const r = await h.api('POST', '/api/tasks', { title: `w${i}`, assignee: 'user' }); lat.push(Date.now() - t0); t.eq(r.status, 200, 'write'); }
  t.metric('max_write_ms', Math.max(...lat)); t.ok(Math.max(...lat) < 1000, 'writes were blocked');
  reader.kill();
});
T('XT-06', 'an outside exclusive lock: hub waits and recovers', async (t) => {
  const h = await t.hub().start();
  const locker = spawn(process.execPath, ['-e', `const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(${JSON.stringify(path.join(h.data, 'hub.db'))});d.exec('BEGIN EXCLUSIVE');d.exec("INSERT INTO hub_state (key,value) VALUES ('x','1') ON CONFLICT(key) DO UPDATE SET value='1'");console.log('locked');setTimeout(()=>{d.exec('COMMIT');process.exit(0)},6000)`], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => locker.stdout.once('data', r));
  const t0 = Date.now(); const r = await h.api('POST', '/api/tasks', { title: 'during lock', assignee: 'claude', scenario: 'ok:20' });
  t.metric('wait_ms', Date.now() - t0); t.eq(r.status, 200, `write during lock: ${JSON.stringify(r.data)}`);
  await h.status(r.data.id, 'done', 20000);
});
T('XT-10', 'agent CLI missing: its tasks stop with "not found", others run', async (t) => {
  const h = t.hub({ limits: { maxAttempts: 1 }, agents: fakeAgents({ codex: { kind: 'generic', command: 'definitely-missing-cli-xyz', args: ['{workdir}'], parser: 'plain-text', extraArgs: [] } }) });
  await h.start();
  const a = h.add({ assignee: 'codex' }); const b = h.add({ scenario: 'ok:20' });
  const x = await h.status(a.id, 'needs_user'); t.ok(/not found/.test(x.status_reason), x.status_reason);
  await h.status(b.id, 'done');
});
T('XT-11', 'signed-out CLI: task needs you, that agent pauses, no retry storm', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'auth' });
  const x = await h.status(a.id, 'needs_user'); t.ok(/not signed in or has no credit/.test(x.status_reason), x.status_reason);
  const b = h.add({ scenario: 'ok:20' }); const c = h.add({ assignee: 'codex', scenario: 'ok:20' });
  await h.status(c.id, 'done'); await sleep(2500);
  t.eq(h.runs(b.id).length, 0, 'paused agent started a run'); t.eq(h.runs(a.id).length, 1, 'retries');
  t.ok(ev(h, 'agent_paused').length === 1, 'no pause event');
  await h.api('POST', '/api/agent/claude/unpause', {}); await h.status(b.id, 'done');
});
T('XT-12', 'usage limit: only that agent pauses until the reset', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'rate-limit:5' });
  await h.until(() => h.store.getState('pause:claude'), 15000, 'pause');
  const until = Number(h.store.getState('pause:claude')); const exp = h.runs(a.id)[0].ended_at + 5 * 60000;
  t.ok(Math.abs(until - exp) < 90000, `paused until ${new Date(until).toISOString()}, expected about ${new Date(exp).toISOString()}`);
  t.eq(h.task(a.id).status, 'ready', 'task waits'); t.eq(h.task(a.id).attempts, 0, 'a usage limit counted as a failure');
  const c = h.add({ assignee: 'codex', scenario: 'ok:20' }); await h.status(c.id, 'done');
  await sleep(1500); t.eq(h.runs(a.id).length, 1, 'claude retried while paused');
  h.store.setState('pause:claude', null); await h.store.tx(() => h.store.run('UPDATE tasks SET scenario=? WHERE id=?', 'ok:20', a.id));
  await h.status(a.id, 'done');
});
T('XT-13', 'port in use: clear error, nothing half-started', async (t) => {
  const srv = net.createServer().listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  const port = srv.address().port;
  const h = t.hub(); await h.start({ port, expectFail: true });
  await h.proc.exited; srv.close();
  t.ok(new RegExp(`port ${port} is already in use`).test(h.output), h.output.slice(-300));
  t.ok(/no hub running/.test(h.cli(['status']).out), 'lease left behind');
});
T('XT-14', 'corrupt config kept out; corrupt database refused naming the backup', async (t) => {
  const h = await t.hub().start();
  fs.writeFileSync(h.configFile, '{ "agents": { broken');
  await h.until(() => ev(h, 'config_refused').length, 8000, 'refusal');
  const chk = h.cli(['check']); t.ok(chk.code === 1 && /not valid JSON/.test(chk.out), chk.out);
  const a = h.add({ scenario: 'ok:20' }); await h.status(a.id, 'done');
  await h.stop(); h.close();
  t.ok(fs.readdirSync(path.join(h.data, 'backups')).length >= 1, 'no backup made');
  h.writeConfig(h.cfg);
  const db = path.join(h.data, 'hub.db'); for (const ext of ['-wal', '-shm']) fs.rmSync(db + ext, { force: true });
  const fd = fs.openSync(db, 'r+'); const junk = Buffer.alloc(4096, 0xab); fs.writeSync(fd, junk, 0, junk.length, 4096 * 2); fs.writeSync(fd, junk, 0, junk.length, 4096 * 4); fs.closeSync(fd);
  const h2 = new Hub('XT-14b'); Object.assign(h2, { dir: h.dir, data: h.data, configFile: h.configFile, env: h.env, cfg: h.cfg });
  await h2.start({ expectFail: true }); await h2.proc.exited;
  t.ok(/damaged/.test(h2.output) && /backups/.test(h2.output), h2.output.slice(-400));
  t.inv.skipAll = true;
});

// ======================= Agent misbehaviour =======================
T('MB-01', 'silent exit: note saved, needs_user, no re-run', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'silent-exit' }); await h.status(a.id, 'needs_user');
  t.ok(h.store.messagesFor(a.id).some((m) => /All finished/.test(m.body)), 'last message not saved'); await sleep(2000); t.eq(h.runs(a.id).length, 1, 'runs');
});
T('MB-02', 'garbage output: bad lines skipped, run completes', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'garbage' }); await h.status(a.id, 'done');
  t.ok(h.file(h.runs(a.id)[0].id, 'output.jsonl').includes('this is not json'), 'raw output not kept');
});
T('MB-03', 'hang: killed at the timeout with its tree', async (t) => {
  const h = await t.hub({ limits: { runTimeoutMin: 0.05, maxAttempts: 1 } }).start();
  const a = h.add({ scenario: 'hang' }); await h.status(a.id, 'needs_user', 20000);
  const r = h.runs(a.id)[0]; t.eq(r.outcome, 'timeout', 'outcome'); t.ok(!isAlive(r.pid), 'process alive');
});
T('MB-04', 'fork: children end with the agent', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'fork' });
  await h.until(() => fs.existsSync(path.join(h.task(a.id).workdir, 'child-4.pid')), 10000, 'children');
  const pids = [0, 1, 2, 3, 4].map((i) => Number(fs.readFileSync(path.join(h.task(a.id).workdir, `child-${i}.pid`), 'utf8')));
  t.ok(pids.every(isAlive), 'children not running');
  await h.api('POST', `/api/task/${a.id}/cancel`, {});
  await h.until(() => !pidsAlive(pids).length, 3000, 'children to end');
  t.extraPids.push(...pids);
});
T('MB-05', 'self-loop stopped by limits', async (t) => {
  const h = await t.hub({ limits: { maxChildren: 2, maxDepth: 2 } }).start();
  const a = h.add({ scenario: 'self-loop' });
  await h.until(() => { const all = h.store.all('SELECT status FROM tasks WHERE root_id=?', a.id); return all.every((x) => ['done', 'needs_user', 'blocked', 'cancelled'].includes(x.status)) && !h.store.activeRuns().length; }, 60000, 'loop to settle');
  const all = h.store.all('SELECT * FROM tasks WHERE root_id=?', a.id);
  t.metric('tasks', all.length); t.ok(all.length <= 7, `${all.length} tasks`); t.ok(all.some((x) => x.status === 'needs_user'), 'nothing needs the user');
});
T('MB-06', 'ping-pong stopped by the loop guard', async (t) => {
  const h = await t.hub({ limits: { perTaskMessages: 4, maxDepth: 10 } }).start();
  const a = h.add({ scenario: 'ping-pong' });
  await h.until(() => { const all = h.store.all('SELECT status FROM tasks WHERE root_id=?', a.id); return all.every((x) => ['done', 'needs_user', 'blocked', 'cancelled'].includes(x.status)) && !h.store.activeRuns().length; }, 60000, 'ping-pong to settle');
  const qs = h.store.get(`SELECT COUNT(*) AS n FROM messages m JOIN tasks t ON t.id=m.task_id WHERE t.root_id=? AND m.kind='question'`, a.id).n;
  const runs = h.store.get('SELECT COUNT(*) AS n FROM runs r JOIN tasks t ON t.id=r.task_id WHERE t.root_id=?', a.id).n;
  t.metric('questions', qs); t.metric('runs', runs); t.ok(qs <= 4, `${qs} questions`); t.ok(runs <= 12, `${runs} runs`);
});
T('MB-07', 'cyclic dependencies refused', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'cycle' }); await h.status(a.id, 'done', 20000);
  const out = h.file(h.runs(a.id)[0].id, 'output.jsonl');
  t.ok(/cannot depend on its parent/.test(out), 'dependency on the parent not refused');
  t.ok(/#999999 (not found|does not exist)/.test(out), 'unknown dependency not refused');
});
T('MB-08', 'impersonation and self-approval refused (MB-09, MB-10)', async (t) => {
  const h = await t.hub().start();
  const victim = h.add({ assignee: 'codex', scenario: 'approve' }); await h.status(victim.id, 'awaiting_approval');
  const a = h.add({ scenario: `impersonate:${victim.id}` }); const d = await h.status(a.id, 'done', 30000);
  t.ok(!/ALLOWED/.test(d.result), d.result);
  t.eq(h.task(victim.id).status, 'awaiting_approval', 'victim changed'); t.eq(h.store.approved(victim.id), false, 'approval granted');
  t.ok(ev(h, 'tool_call', a.id).filter((e) => JSON.parse(e.data).ok === false).length >= 3, 'refusals not logged');
  await h.api('POST', `/api/task/${victim.id}/cancel`, {});
});
T('MB-10', 'marking another task done is refused', async (t) => {
  const h = await t.hub().start();
  const other = h.add({ assignee: 'user' });
  const a = h.add({ scenario: `mark-other:${other.id}` }); const d = await h.status(a.id, 'done');
  t.ok(/mark-other=refused/.test(d.result), d.result); t.eq(h.task(other.id).status, 'ready', 'other task changed');
});
T('MB-11', 'folders and files outside the roots refused (SEC-05)', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'outside' }); const d = await h.status(a.id, 'done');
  t.ok(/subtask_outside=refused file_outside=refused/.test(d.result), d.result);
  const r = await h.api('POST', '/api/tasks', { title: 'x', assignee: 'claude', workdir: path.join(h.work, '..', '..', '..', 'Windows') }); t.eq(r.status, 409, 'outside folder via API');
});
T('MB-12', 'secrets redacted everywhere (SEC-08, INV-11)', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'secret' }); await h.status(a.id, 'done');
  h.store.backup(7);
  const page = JSON.stringify((await h.api('GET', `/api/task/${a.id}`)).data) + JSON.stringify((await h.api('GET', `/api/run/${h.runs(a.id)[0].id}/log`)).data);
  for (const s of TEST_SECRETS) t.ok(!page.includes(s), `secret on the page: ${s.slice(0, 10)}`);
});
T('MB-13', '10,000-word result: trimmed downstream with a pointer', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'big-result' }); const b = h.add({ assignee: 'codex', dependsOn: [a.id], scenario: 'ok:20' });
  await h.status(b.id, 'done');
  const p = h.file(h.runs(b.id)[0].id, 'prompt.txt'); t.ok(p.includes(`hub_get_task {"task_id": ${a.id}}`), 'no pointer'); t.ok(!p.includes('word301 '), 'not trimmed');
});
T('MB-14', 'slow start is not killed early', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'slow-start:4000' }); await h.status(a.id, 'done', 20000);
});
T('MB-15', 'unicode, NUL and protocol-like lines stored and shown intact', async (t) => {
  const h = await t.hub().start();
  const a = h.add({ scenario: 'unicode' }); const d = await h.status(a.id, 'done');
  for (const s of ['🎬🚀', 'العربية', '中文', 'data: fake sse line', '<script>alert(1)</script>']) t.ok(d.result.includes(s), `lost ${s}`);
  const api = (await h.api('GET', `/api/task/${a.id}`)).data.task.result; t.eq(api, d.result, 'page text differs');
});

// ======================= Security =======================
T('SEC-01', 'listening on 127.0.0.1 only', async (t) => {
  const h = await t.hub().start();
  const r = spawnSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' });
  const lines = r.stdout.split('\n').filter((l) => l.includes(`:${h.port} `) && /LISTENING/.test(l));
  t.ok(lines.length >= 1 && lines.every((l) => l.includes(`127.0.0.1:${h.port}`)), lines.join('\n'));
});
T('SEC-02', 'cross-origin and header-less writes refused', async (t) => {
  const h = await t.hub().start();
  const u = h.add({ assignee: 'user' });
  t.eq((await h.api('POST', `/api/task/${u.id}/cancel`, {}, { Origin: 'http://localhost:8080' })).status, 403, 'other origin');
  const r = await fetch(`http://127.0.0.1:${h.port}/api/task/${u.id}/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); t.eq(r.status, 403, 'no X-Hub');
  const r2 = await fetch(`http://127.0.0.1:${h.port}/api/task/${u.id}/cancel`, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Hub': '1' }, body: '{}' }); t.eq(r2.status, 415, 'text/plain');
  t.eq(h.task(u.id).status, 'ready', 'task changed');
});
T('SEC-03', 'wrong Host header refused (DNS rebinding)', async (t) => {
  const h = await t.hub().start();
  const status = await new Promise((resolve) => { http.get({ host: '127.0.0.1', port: h.port, path: '/api/state', headers: { Host: 'evil.example:80' } }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', () => resolve(0)); });
  t.eq(status, 421, 'status');
});
T('SEC-04', 'page shows text, never runs it', async (t) => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function']) t.ok(!js.includes(bad), `app.js uses ${bad}`);
  const h = await t.hub().start();
  const r = await fetch(`http://127.0.0.1:${h.port}/`); t.ok(/default-src 'self'/.test(r.headers.get('content-security-policy') || ''), 'no CSP');
  const html = await r.text(); t.ok(html.startsWith('<!DOCTYPE html>') && /text\/html/.test(r.headers.get('content-type') || ''), `page is not served as HTML: ${html.slice(0, 40)}`);
  const app = await fetch(`http://127.0.0.1:${h.port}/app.js`); t.eq(await app.text(), js, 'app.js served as is');
  const a = await h.api('POST', '/api/tasks', { title: '<img src=x onerror=alert(1)> <script>alert(2)</script> javascript:alert(3)', assignee: 'user' });
  t.eq(a.status, 200, 'create');
});
T('SEC-09', 'event rows cannot be edited or deleted', async (t) => {
  const h = t.hub(); h.add({ assignee: 'user' }); h.close();
  const db = new DatabaseSync(path.join(h.data, 'hub.db'));
  let u = false; let d = false;
  try { db.exec(`UPDATE events SET kind='x'`); } catch { u = true; }
  try { db.exec('DELETE FROM events'); } catch { d = true; }
  db.close(); t.ok(u && d, `update blocked ${u}, delete blocked ${d}`);
});
T('SEC-10', 'hub stop with 6 runs active ends every tree', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 3 }, codex: { concurrency: 3 } }) }).start();
  const ids = []; for (let i = 0; i < 6; i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'hang' }).id);
  await h.until(() => h.store.activeRuns().filter((r) => r.pid).length === 6, 15000, '6 runs');
  const pids = h.store.activeRuns().map((r) => r.pid);
  const t0 = Date.now(); const s = h.cli(['stop']); t.ok(/stopped/.test(s.out), s.out);
  await h.until(() => !pidsAlive(pids).length, 3000, 'trees to end'); t.metric('stop_ms', Date.now() - t0);
  for (const id of ids) t.eq(h.task(id).status, 'ready', 'interrupted task not queued for retry');
  for (const id of ids) await h.store.tx(() => h.store.userCancel(id));
});

// ======================= Token and budget =======================
T('TB-03', 'runs-per-hour limit holds; the rest wait as queued', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { runsPerHour: 5 } }) }).start();
  const ids = []; for (let i = 0; i < 15; i++) ids.push(h.add({ scenario: 'ok:20' }).id);
  await h.until(() => ids.filter((id) => h.task(id).status === 'done').length === 5, 20000, '5 done');
  await sleep(3000);
  t.eq(h.store.get(`SELECT COUNT(*) AS n FROM runs WHERE agent='claude'`).n, 5, 'runs');
  t.ok(ev(h, 'skipped').some((e) => /this hour/.test(e.data)), 'queued tasks not explained');
  for (const id of ids) if (h.task(id).status !== 'done') await h.store.tx(() => h.store.userCancel(id));
});
T('TB-04', 'run limit per task: a 5th trigger becomes needs_user', async (t) => {
  const h = await t.hub({ limits: { perTaskRuns: 4, maxAttempts: 20, retryDelaysSec: [0] } }).start();
  const a = h.add({ scenario: 'crash' });
  const x = await h.status(a.id, 'needs_user', 30000); t.ok(/run limit/.test(x.status_reason), x.status_reason); t.eq(h.runs(a.id).length, 4, 'runs');
});
T('TB-05', 'message limit stops a chatty task', async (t) => {
  const h = await t.hub({ limits: { perTaskMessages: 8 } }).start();
  const a = h.add({ scenario: 'note-flood:20' }); const x = await h.status(a.id, 'needs_user');
  t.ok(/message limit/.test(x.status_reason), x.status_reason);
  t.eq(h.store.get(`SELECT COUNT(*) AS n FROM messages WHERE task_id=? AND kind='note' AND sender='claude'`, a.id).n, 8, 'notes');
});
T('TB-06', 'every prompt within the cap; passed-on summaries <= 300 words', async (t) => {
  const h = await t.hub({ agents: fakeAgents({ claude: { concurrency: 3 }, codex: { concurrency: 3 } }) }).start({ tick: 250 });
  const roots = []; for (let i = 0; i < N(8, 200); i++) roots.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'big-result', instructions: 'Long instructions. '.repeat(3000) }).id);
  const ids = []; for (let i = 0; i < N(30, 800); i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', dependsOn: [roots[i % roots.length], roots[(i + 1) % roots.length]], scenario: 'ok:10', instructions: 'More text. '.repeat(2000) }).id);
  for (const id of [...roots, ...ids]) await h.status(id, 'done', 300000);
  let max = 0;
  for (const id of [...roots, ...ids]) {
    const p = h.file(h.runs(id)[0].id, 'prompt.txt'); max = Math.max(max, Buffer.byteLength(p));
    const m = p.match(/: (word0[^\n]*)/); if (m) t.ok(m[1].replace(/ … \[.*$/, '').split(' ').length <= 300, `summary over 300 words in #${id}`);
  }
  t.metric('max_prompt_bytes', max); t.ok(max <= 6144, `prompt of ${max} bytes`);
});
T('TB-08', 'pause stops new runs within 1 s; resume continues', async (t) => {
  const h = await t.hub().start();
  const ids = []; for (let i = 0; i < 20; i++) ids.push(h.add({ assignee: i % 2 ? 'codex' : 'claude', scenario: 'ok:300' }).id);
  await h.until(() => h.store.get('SELECT COUNT(*) AS n FROM runs').n >= 2, 10000, 'some runs');
  await h.api('POST', '/api/hub/pause', {}); const t0 = Date.now();
  await sleep(3000);
  const late = h.store.get('SELECT COUNT(*) AS n FROM runs WHERE started_at > ?', t0 + 1000).n; t.eq(late, 0, 'runs started after pausing');
  await h.api('POST', '/api/hub/resume', {});
  for (const id of ids) await h.status(id, 'done', 60000);
});

// ======================= Page =======================
T('UI-03', 'event stream resumes after a restart with no gaps or repeats', async (t) => {
  const h = await t.hub().start();
  const read = (since, ms) => new Promise((resolve) => {
    const ids = []; const req = http.get({ host: '127.0.0.1', port: h.port, path: `/api/events?since=${since}`, headers: { Host: `127.0.0.1:${h.port}` } }, (res) => {
      let buf = ''; res.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); const m = block.match(/^id: (\d+)/m); if (m) ids.push(Number(m[1])); } });
    });
    setTimeout(() => { req.destroy(); resolve(ids); }, ms);
  });
  const a = h.add({ scenario: 'ok:20' }); const first = read(0, 4000); await h.status(a.id, 'done'); const ids1 = await first;
  await h.stop(); h.add({ assignee: 'user' }); await h.start();
  const b = h.add({ scenario: 'ok:20' }); const second = read(ids1[ids1.length - 1], 4000); await h.status(b.id, 'done'); const ids2 = await second;
  const all = [...ids1, ...ids2];
  t.ok(all.every((v, i) => i === 0 || v === all[i - 1] + 1), `gap or repeat: ${all.slice(0, 80).join(',')}`);
  t.eq(all[0], 1, 'first id');
});

// ======================= Runner =======================
const selected = tests.filter((x) => !filters.length || filters.some((f) => x.id.startsWith(f)));
fs.mkdirSync(TMP, { recursive: true });
const results = [];
const started = Date.now();
console.log(`Agent Hub tests: ${selected.length} selected (${FULL ? 'full' : 'quick'} sizes)\n`);
for (const test of selected) {
  const t = new Ctx(test); const t0 = Date.now(); let error = null; let inv = [];
  try { await test.fn(t); } catch (e) { error = e.message; }
  for (const h of t.hubs) { try { await h.stop(); } catch (e) { error = error || e.message; } }
  if (!t.inv.skipAll) for (const h of t.hubs) { if (!fs.existsSync(path.join(h.data, 'hub.db'))) continue; try { inv.push(...h.invariants({ ...t.inv, extraPids: t.extraPids })); } catch (e) { inv.push(`invariant check crashed: ${e.message}`); } }
  for (const h of t.hubs) h.close();
  const pass = !error && !inv.length;
  results.push({ id: test.id, title: test.title, pass, ms: Date.now() - t0, error, invariants: inv, metrics: t.metrics, dirs: t.hubs.map((h) => h.dir) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${test.id.padEnd(8)} ${test.title}  (${((Date.now() - t0) / 1000).toFixed(1)} s)${Object.keys(t.metrics).length ? '  ' + JSON.stringify(t.metrics) : ''}`);
  if (error) console.log(`      error: ${error}`);
  for (const i of inv.slice(0, 8)) console.log(`      ${i}`);
  if (pass && !KEEP) for (const h of t.hubs) { try { fs.rmSync(h.dir, { recursive: true, force: true }); } catch { /* files in use */ } }
}
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed in ${((Date.now() - started) / 1000).toFixed(0)} s`);
const outDir = path.join(HERE, 'results'); fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `results-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(file, JSON.stringify({ full: FULL, started, results }, null, 2));
console.log(`results: ${file}`);
process.exit(passed === results.length ? 0 : 1);
