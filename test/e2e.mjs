#!/usr/bin/env node
// Real-agent end-to-end tests (E2E). Each costs real runs on the user's Claude and Codex plans.
// usage: node test/e2e.mjs <E2E-id>
import fs from 'node:fs';
import path from 'node:path';
import { Hub, ROOT } from './harness.mjs';
import { readableLog } from '../lib/mcp.mjs';
import { isAlive } from '../lib/proc.mjs';

const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'hub.config.json'), 'utf8'));
const id = process.argv[2];
const SETTLED = ['done', 'needs_user', 'blocked', 'awaiting_approval', 'cancelled'];

const TESTS = {
  'E2E-05': { title: 'Codex loads the hub tools from -c overrides and writes to the hub', tasks: [{ assignee: 'codex', title: 'Say hello', instructions: 'Create a file named hello.txt in your folder containing exactly one line: hello from codex\nThen finish the task (summary of one sentence, files: ["hello.txt"]).' }] },
  'E2E-01': { title: 'Claude background run uses the hub tools and finishes', tasks: [{ assignee: 'claude', title: 'Say hello', instructions: 'Create a file named hello.txt in your folder containing exactly one line: hello from claude\nThen finish the task (summary of one sentence, files: ["hello.txt"]).' }] },
};

const spec = TESTS[id];
if (!spec) { console.error(`unknown test ${id}; known: ${Object.keys(TESTS).join(', ')}`); process.exit(2); }
const h = new Hub(id, { agents: real.agents, limits: { ...real.limits, retryDelaysSec: [60], maxAttempts: 1, runTimeoutMin: 10 } });
console.log(`${id}: ${spec.title}\ndata: ${h.data}`);
await h.start();
const tasks = spec.tasks.map((t) => h.add(t));
const t0 = Date.now();
try {
  const paused = (t) => h.task(t.id).status === 'ready' && Number(h.store.getState(`pause:${t.assignee}`) || 0) > Date.now();
  await h.until(() => tasks.every((t) => SETTLED.includes(h.task(t.id).status) || paused(t)) && !h.store.activeRuns().length, 10 * 60 * 1000, 'tasks to settle');
  for (const a of ['claude', 'codex']) { const p = Number(h.store.getState(`pause:${a}`) || 0); if (p > Date.now()) console.log(`${a} paused until ${new Date(p).toLocaleString()}`); }
} catch (e) { console.log(`!! ${e.message}`); }
for (const t of tasks) {
  const x = h.task(t.id);
  console.log(`\n#${x.id} ${x.assignee} → ${x.status}${x.status_reason ? ` (${x.status_reason})` : ''}\nresult: ${x.result || '-'}\nfiles: ${x.artifacts || '-'}`);
  for (const r of h.runs(t.id)) {
    console.log(`run ${r.id}: ${r.status}/${r.outcome} exit ${r.exit_code} final ${r.final_status} session ${r.session_id} tokens ${r.tokens_in}/${r.tokens_out} cost ${r.cost} ${((r.ended_at - r.started_at) / 1000).toFixed(1)} s${r.error ? `\n  error: ${r.error}` : ''}`);
    console.log('  command: ' + h.file(r.id, 'command.txt'));
    console.log('  output:\n    ' + readableLog(h.file(r.id, 'output.jsonl')).slice(-25).join('\n    ').slice(0, 5000));
    const err = h.file(r.id, 'stderr.txt'); if (err.trim()) console.log('  stderr (tail):\n    ' + err.trim().split('\n').slice(-15).join('\n    '));
  }
  const f = path.join(x.workdir, 'hello.txt'); if (fs.existsSync(f)) console.log(`hello.txt: ${JSON.stringify(fs.readFileSync(f, 'utf8'))}`);
}
const started = h.store.all(`SELECT actor, run_id FROM events WHERE kind='tool_server_started' ORDER BY seq`);
console.log(`\nhub tool server started by: ${started.map((s) => `${s.actor} (run ${s.run_id})`).join(', ') || 'nobody'}`);
const calls = h.store.all(`SELECT actor, data FROM events WHERE kind='tool_call' ORDER BY seq`);
console.log(`\nhub tool calls: ${calls.map((c) => `${c.actor}:${JSON.parse(c.data).tool}${JSON.parse(c.data).ok ? '' : '(refused)'}`).join(', ') || 'none'}`);
console.log(`elapsed ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await h.stop();
const inv = h.invariants();
console.log(inv.length ? `INVARIANTS:\n  ${inv.join('\n  ')}` : 'invariants: all hold');
const left = h.store.all('SELECT pid FROM runs').map((r) => r.pid).filter((p) => p && isAlive(p));
if (left.length) console.log(`processes still alive: ${left.join(', ')}`);
h.close();
