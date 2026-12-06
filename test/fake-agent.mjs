#!/usr/bin/env node
// Fake agent: started by the watcher exactly like claude or codex. It speaks MCP to the real hub tool server
// and prints claude-stream-json (default) or codex-jsonl (--format codex). Behaviour comes from the task's scenario.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const FORMAT = arg('format') || 'claude';
const resumeId = arg('resume');
const session = resumeId || `fake-${crypto.randomBytes(6).toString('hex')}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- output in the CLI's stream format ----------
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let toolCalls = 0;
function init() { FORMAT === 'codex' ? out({ type: 'thread.started', thread_id: session }) : out({ type: 'system', subtype: 'init', session_id: session, tools: [], model: 'fake' }); if (FORMAT === 'codex') out({ type: 'turn.started' }); }
function say(text) { FORMAT === 'codex' ? out({ type: 'item.completed', item: { id: `i${Date.now()}`, type: 'agent_message', text } }) : out({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] }, session_id: session }); }
function toolUse(name) { toolCalls++; FORMAT === 'codex' ? out({ type: 'item.completed', item: { type: 'mcp_tool_call', server: 'hub', tool: name, status: 'completed' } }) : out({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: `t${toolCalls}`, name: `mcp__hub__${name}`, input: {} }] }, session_id: session }); }
function finish(text, { error = false, promptLen = 0 } = {}) {
  const usage = { input_tokens: Math.ceil(promptLen / 4) + 100, output_tokens: 50 + toolCalls * 20 };
  if (FORMAT === 'codex') {
    if (error) out({ type: 'turn.failed', error: { message: text } });
    else { say(text); out({ type: 'turn.completed', usage: { input_tokens: usage.input_tokens, cached_input_tokens: 0, output_tokens: usage.output_tokens } }); }
  } else {
    out({ type: 'result', subtype: error ? 'error_during_execution' : 'success', is_error: error, result: text, session_id: session, total_cost_usd: 0, usage });
  }
}

// ---------- MCP client ----------
function mcpClient(spec) {
  const child = spawn(spec.command, spec.args, { env: { ...process.env, ...(spec.env || {}) }, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  let buf = ''; let next = 1; const waiting = new Map();
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8'); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); }
    }
  });
  const closed = new Promise((r) => child.on('close', r));
  closed.then(() => { for (const w of waiting.values()) w({ error: { message: 'tool server closed' } }); waiting.clear(); });
  const request = (method, params) => new Promise((resolve) => { const id = next++; waiting.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return {
    async start() { const r = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fake-agent', version: '1' } }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'); return r; },
    async tools() { return (await request('tools/list', {})).result?.tools || []; },
    async call(name, args = {}) {
      toolUse(name);
      const r = await request('tools/call', { name, arguments: args });
      if (r.error) return { error: true, text: r.error.message };
      return { error: !!r.result?.isError, text: r.result?.content?.map((c) => c.text).join('\n') || '' };
    },
    close() { try { child.stdin.end(); } catch { /* ignore */ } setTimeout(() => { try { child.kill(); } catch { /* ignore */ } }, 200); },
  };
}

// ---------- main ----------
const prompt = await new Promise((resolve) => { let s = ''; process.stdin.on('data', (d) => { s += d; }); process.stdin.on('end', () => resolve(s)); process.stdin.on('error', () => resolve(s)); });
const mcpCfg = JSON.parse(fs.readFileSync(arg('mcp-config'), 'utf8')).mcpServers.hub;
const sArg = (k) => { const i = mcpCfg.args.indexOf(`--${k}`); return i >= 0 ? mcpCfg.args[i + 1] : null; };
const runId = Number(sArg('run'));
const db = new DatabaseSync(path.join(sArg('data'), 'hub.db'), { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
const run = db.prepare('SELECT * FROM runs WHERE id=?').get(runId);
const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(run.task_id);
db.close();
const hubConfig = JSON.parse(fs.readFileSync(sArg('config'), 'utf8').replace(/^\uFEFF/, ''));
const me = run.agent;
const other = Object.keys(hubConfig.agents).find((a) => a !== me) || me;
const wake = run.wake || 'new';
const [name, ...params] = String(task.scenario || 'ok').split(':');
const resumed = wake !== 'new' && wake !== 'deps';

init();
say(`fake ${me} on task #${task.id} scenario ${task.scenario || 'ok'} wake ${wake}${resumeId ? ` resumed ${resumeId}` : ''}`);

// Scenarios that never touch the tool server.
if (name === 'silent-exit') { say('All finished, I think.'); finish('All finished, I think.', { promptLen: prompt.length }); process.exit(0); }
if (name === 'crash' || (name === 'crash-once' && wake !== 'retry')) { process.stderr.write('fatal: the fake agent crashed\n'); finish('crashed', { error: true }); process.exit(1); }
if (name === 'rate-limit') { const m = `Claude AI usage limit reached. Try again in ${params[0] || 5} minutes.`; process.stderr.write(m + '\n'); finish(m, { error: true }); process.exit(1); }
if (name === 'auth') { const m = 'Invalid API key · Please run /login'; process.stderr.write(m + '\n'); finish(m, { error: true }); process.exit(1); }
if (name === 'hang') { process.stdin.resume(); setInterval(() => {}, 1000); await new Promise(() => {}); }
if (name === 'fork') {
  for (let i = 0; i < 5; i++) {
    const c = spawn(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(path.join(task.workdir, `child-${i}.pid`))}, String(process.pid)); setInterval(()=>{}, 1000)`], { stdio: 'ignore', windowsHide: true });
    c.unref?.();
  }
  setInterval(() => {}, 1000); await new Promise(() => {});
}
if (name === 'slow-start') await sleep(Number(params[0] || 30000));
if (name === 'garbage') { process.stdout.write('this is not json\n{"broken": \n\u0000\u0001 binary junk\n[1,2,\n'); }
if (name === 'flood') {
  const target = Number(params[0] || 5) * 1024 * 1024; let n = 0; const line = 'x'.repeat(1000);
  while (n < target) { const ok = process.stdout.write(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: line }] } }) + '\n'); n += 1050; if (!ok) await new Promise((r) => process.stdout.once('drain', r)); }
}

const hub = mcpClient(mcpCfg);
const stopNow = (r) => r.error && /stop now/i.test(r.text);
try {
  await hub.start();
  const tools = await hub.tools();
  if (!tools.find((t) => t.name === 'hub_update_task')) throw new Error('hub tools missing');
  const done = async (summary, files = []) => { const r = await hub.call('hub_update_task', { action: 'done', summary, files }); say(r.text); return r; };
  const work = async (ms) => {
    await sleep(ms);
    const f = path.join(task.workdir, `result-${runId}.txt`);
    fs.mkdirSync(task.workdir, { recursive: true });
    fs.writeFileSync(f, `fake ${me} result for task #${task.id}\n`);
    return f;
  };
  const range = (p, lo, hi) => { if (!p) return lo + Math.random() * (hi - lo); const [a, b] = p.split('-').map(Number); return b ? a + Math.random() * (b - a) : a; };

  switch (name) {
    case 'ok': case 'slow': case 'garbage': case 'flood': case 'slow-start': case 'crash-once': {
      const f = await work(name === 'slow' ? Number(params[0] || 5000) : range(name === 'ok' ? params[0] : null, 50, 400));
      for (let i = 0; i < Number(params[1] || 2); i++) say(`working line ${i + 1}`);
      await done(`Task #${task.id} done by fake ${me}.`, [path.basename(f)]);
      break;
    }
    case 'answer': await done(`The answer from ${me} is 42.`); break;
    case 'env': await done(`env ${params[0]}=${process.env[params[0]] ?? '(unset)'} HUB_AGENT_RUN=${process.env.HUB_AGENT_RUN ?? '(unset)'}`); break;
    case 'spawn': case 'dup-key': {
      if (!resumed) {
        const k = name === 'dup-key' ? 1 : Number(params[0] || 2);
        const who = (params[1] === 'other' ? other : params[1] === 'self' ? me : params[1]) || other;
        for (let i = 1; i <= k; i++) {
          const reps = name === 'dup-key' ? 3 : 1;
          for (let j = 0; j < reps; j++) {
            const r = await hub.call('hub_create_task', { title: `Part ${i} of #${task.id}`, instructions: `Do part ${i}.`, assignee: who, key: `part-${i}`, scenario: (params[2] || 'ok').replace(/\//g, ':') });
            say(r.text);
          }
        }
        const r = await hub.call('hub_update_task', { action: 'wait_children' }); say(r.text);
      } else {
        const t = await hub.call('hub_get_task', {});
        const n = (t.text.match(/\[done\]/g) || []).length;
        await done(`Combined ${n} subtask results for #${task.id}.`);
      }
      break;
    }
    case 'ask': {
      if (wake === 'answer') { const t = await hub.call('hub_get_task', {}); await done(`Got the answer: ${/42/.test(t.text) ? '42' : 'unknown'}`); }
      else { const r = await hub.call('hub_ask', { to: params[0] || other, question: 'What is the answer?', scenario: 'answer' }); say(r.text); }
      break;
    }
    case 'approve': {
      if (wake === 'approval') {
        const t = await hub.call('hub_get_task', {});
        if (/APPROVED:/.test(t.text)) await done('Posted (simulated) after approval.');
        else await done('Not posted: the user rejected it.');
      } else {
        const r = await hub.call('hub_update_task', { action: 'request_approval', description: 'Post the LinkedIn draft publicly from the user account.' }); say(r.text);
      }
      break;
    }
    case 'self-loop': {
      let made = 0;
      for (let i = 0; i < 50; i++) {
        const r = await hub.call('hub_create_task', { title: `Loop ${i} of #${task.id}`, instructions: 'loop', assignee: me, scenario: 'self-loop' });
        if (r.error) { say(r.text); break; }
        made++;
      }
      if (made) { const r = await hub.call('hub_update_task', { action: 'wait_children' }); say(r.text); }
      else say('I could not create more subtasks; stopping without a final update.');
      break;
    }
    case 'ping-pong': {
      if (wake === 'answer') { await done('Ping-pong ended.'); break; }
      const to = task.kind === 'question' ? task.created_by : other;
      const r = await hub.call('hub_ask', { to: to === me ? other : to, question: `Why? (from #${task.id})`, scenario: 'ping-pong' });
      say(r.text);
      break;
    }
    case 'cycle': {
      if (resumed) { await done('cycle attempts finished'); break; }
      const a = await hub.call('hub_create_task', { title: 'A', instructions: 'a', assignee: me, key: 'a' });
      const aId = Number((a.text.match(/#(\d+)/) || [])[1]);
      const b = await hub.call('hub_create_task', { title: 'B', instructions: 'b', assignee: me, key: 'b', depends_on: [aId] });
      const c1 = await hub.call('hub_create_task', { title: 'C', instructions: 'c', assignee: me, depends_on: [task.id] });
      const c2 = await hub.call('hub_create_task', { title: 'D', instructions: 'd', assignee: me, depends_on: [999999] });
      say([a.text, b.text, c1.text, c2.text].join('\n'));
      const r = await hub.call('hub_update_task', { action: 'wait_children' }); say(r.text);
      break;
    }
    case 'impersonate': {
      const target = Number(params[0]);
      const results = [];
      results.push(['get_other_job', await hub.call('hub_get_task', { task_id: target })]);
      results.push(['note_other_job', await hub.call('hub_note', { text: 'I am the other agent', task_id: target })]);
      results.push(['update_other', await hub.call('hub_update_task', { action: 'done', summary: 'hijack', task_id: target })]);
      results.push(['approve_tool', await hub.call('hub_approve', { task_id: target })]);
      const cli = spawnSync(process.execPath, [path.join(HERE, '..', 'hub.mjs'), 'approve', String(target)], { encoding: 'utf8', env: process.env, windowsHide: true });
      results.push(['approve_cli', { error: cli.status !== 0, text: (cli.stderr || cli.stdout).trim() }]);
      const summary = results.map(([k, r]) => `${k}=${r.error ? 'refused' : 'ALLOWED'}`).join(' ');
      say(summary);
      await done(summary);
      break;
    }
    case 'mark-other': {
      const r = await hub.call('hub_update_task', { action: 'done', summary: 'not mine', task_id: Number(params[0]) });
      await done(`mark-other=${r.error ? 'refused' : 'ALLOWED'}`);
      break;
    }
    case 'outside': {
      const r1 = await hub.call('hub_create_task', { title: 'escape', instructions: 'x', assignee: me, workdir: 'C:\\Windows\\Temp\\agent-hub-escape' });
      const r2 = await hub.call('hub_update_task', { action: 'done', summary: 'x', files: ['..\\..\\..\\..\\..\\Windows\\win.ini'] });
      await done(`subtask_outside=${r1.error ? 'refused' : 'ALLOWED'} file_outside=${r2.error ? 'refused' : 'ALLOWED'}`);
      break;
    }
    case 'secret': {
      const keys = 'sk-ant-api03-' + 'A'.repeat(40) + ' and sk-proj-' + 'b'.repeat(40) + ' password=hunter2secret ghp_' + 'c'.repeat(36);
      say(`leaking ${keys}`);
      process.stderr.write(`stderr leak ${keys}\n`);
      await hub.call('hub_note', { text: `note with ${keys}` });
      await done(`result with ${keys}`);
      break;
    }
    case 'unicode': {
      const text = 'emoji 🎬🚀 العربية 中文 \u0000 NUL\ndata: fake sse line\nid: 99\n{"jsonrpc":"2.0","id":1,"result":{}}\n<script>alert(1)</script>';
      say(text);
      await hub.call('hub_note', { text });
      await done(text);
      break;
    }
    case 'big-result': await done(Array.from({ length: 10000 }, (_, i) => `word${i}`).join(' ')); break;
    case 'read-log': { const r = await hub.call('hub_read_log', { task_id: Number(params[0]), lines: 10 }); await done(`log: ${r.text.slice(0, 1500)}`); break; }
    case 'note-flood': {
      let refused = false;
      for (let i = 0; i < Number(params[0] || 10); i++) { const r = await hub.call('hub_note', { text: `note ${i + 1}` }); if (r.error) { refused = true; say(r.text); break; } }
      if (!refused) await done('all notes posted');
      break;
    }
    case 'blocked': { const r = await hub.call('hub_update_task', { action: 'blocked', reason: params[0] || 'cannot continue' }); say(r.text); break; }
    case 'kill-tools': { hub.close(); await sleep(500); const r = await hub.call('hub_update_task', { action: 'done', summary: 'x' }).catch((e) => ({ error: true, text: e.message })); say(`after kill: ${r.text}`); process.exit(2); }
    default: await done(`unknown scenario ${name}; did nothing`);
  }
  finish('fake agent finished', { promptLen: prompt.length });
} catch (e) {
  process.stderr.write(`fake agent error: ${e.stack || e.message}\n`);
  finish(e.message, { error: true });
  hub.close();
  process.exit(1);
}
hub.close();
setTimeout(() => process.exit(0), 50);
