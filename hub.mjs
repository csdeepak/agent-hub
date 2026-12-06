#!/usr/bin/env node
// Agent Hub command line. `hub start` runs the watcher and the page; other commands work on the same database.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig, configPath, dataDir, HUB_SCRIPT } from './lib/config.mjs';
import { Store, HubError } from './lib/store.mjs';
import { resolveCommand } from './lib/proc.mjs';

const HELP = `Agent Hub: Claude and Codex as coworkers on this laptop.

  hub start [--port N] [--open]        run the watcher and the page (http://127.0.0.1:4317)
  hub add "<title>" --to <agent|user> [--do "<instructions>" | --file <path>]
          [--accept "<criteria>"] [--after 3,4] [--priority 1|2|3] [--approval]
  hub list [--status <status>]         recent tasks
  hub show <id>                        one task with messages, runs and results
  hub say <id> "<text>"                send an instruction (wakes a finished or stuck task)
  hub approve <id> ["note"]            approve a pending approval request
  hub reject <id> ["note"]
  hub done <id> "<answer or result>"   finish a task assigned to you (answers a question)
  hub cancel <id> | retry <id> | reassign <id> <agent>
  hub pause | resume                   stop or restart launching agents
  hub tail <id> [--follow]             readable output of the task's latest run
  hub stop [--kill]                    stop the running hub (its agent runs are ended and retried later)
  hub check                            validate the config and find the agent CLIs
  hub status                           is a hub running, what is busy
  hub install-startup | uninstall-startup   start the hub when you sign in to Windows

Options: --config <file> (or HUB_CONFIG), --data <dir> (or HUB_DATA).`;

function parse(argv) {
  const pos = []; const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v !== undefined && !v.startsWith('--')) { opt[k] = v; i++; } else opt[k] = true; }
    else pos.push(a);
  }
  return { pos, opt };
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'mcp') {
  const { serve } = await import('./lib/mcp.mjs');
  serve(rest);
} else {
  const { pos, opt } = parse(rest);
  if (opt.config) process.env.HUB_CONFIG = path.resolve(opt.config);
  if (opt.data) process.env.HUB_DATA = path.resolve(opt.data);
  try {
    await main(cmd, pos, opt);
  } catch (e) {
    console.error(e instanceof HubError ? `refused: ${e.message}` : `error: ${e.message}`);
    process.exitCode = 1;
  }
}

function open() {
  const config = loadConfig();
  return { config, store: new Store(dataDir(), config) };
}

function fmtTask(t) {
  const reason = t.status_reason ? ` (${t.status_reason})` : '';
  return `#${String(t.id).padEnd(4)} ${t.status.padEnd(17)} ${t.assignee.padEnd(7)} ${t.title}${reason}`;
}

const USER_ONLY = new Set(['add', 'say', 'approve', 'reject', 'done', 'cancel', 'retry', 'reassign', 'pause', 'resume', 'stop', 'start', 'install-startup', 'uninstall-startup']);

async function main(cmd, pos, opt) {
  // MB-09: an agent run (which has HUB_AGENT_RUN set) cannot use the user's commands, approvals included.
  if (process.env.HUB_AGENT_RUN && USER_ONLY.has(cmd)) throw new HubError(`"hub ${cmd}" is for the user only and cannot be run from an agent run; use the hub tools instead`);
  switch (cmd) {
    case undefined: case 'help': case '--help': case '-h': console.log(HELP); return;
    case 'start': return start(opt);
    case 'check': return check();
    case 'add': {
      const { store } = open();
      const title = pos[0];
      let instructions = typeof opt.do === 'string' ? opt.do : '';
      if (opt.file) instructions = fs.readFileSync(path.resolve(opt.file), 'utf8');
      const t = store.createTask({ title, instructions, acceptance: typeof opt.accept === 'string' ? opt.accept : '', assignee: opt.to, priority: opt.priority ? Number(opt.priority) : 2,
        dependsOn: opt.after ? String(opt.after).split(',').map((s) => Number(s.trim().replace(/^#/, ''))) : [], needsApproval: !!opt.approval, workdir: typeof opt.dir === 'string' ? opt.dir : undefined,
        scenario: typeof opt.scenario === 'string' ? opt.scenario : undefined, startAt: opt.at ? Date.parse(opt.at) || undefined : undefined }, 'user');
      console.log(`created ${fmtTask(t)}\nfolder: ${t.workdir}`);
      return;
    }
    case 'list': {
      const { store } = open();
      const rows = store.listTasks({ status: opt.status, limit: Number(opt.limit || 40) });
      console.log(rows.length ? rows.map(fmtTask).join('\n') : 'no tasks');
      return;
    }
    case 'show': {
      const { store } = open();
      const d = store.taskDetail(Number(pos[0]));
      if (!d) throw new HubError(`task #${pos[0]} not found`);
      const t = d.task;
      const lines = [fmtTask(t), `job #${t.root_id}${t.parent_id ? `  parent #${t.parent_id}` : ''}  folder ${t.workdir}`];
      if (t.instructions) lines.push('', 'Instructions:', t.instructions);
      if (t.result) lines.push('', 'Result:', t.result);
      if (d.deps.length) lines.push('', 'Depends on:', ...d.deps.map(fmtTask));
      if (d.children.length) lines.push('', 'Subtasks:', ...d.children.map(fmtTask));
      const pending = d.approvals.filter((a) => a.status === 'pending');
      if (pending.length) lines.push('', 'Waiting for your approval:', ...pending.map((a) => `  ${a.description}`), `  → hub approve ${t.id}   or   hub reject ${t.id}`);
      if (d.messages.length) lines.push('', 'Messages:', ...d.messages.map((m) => `  [${m.sender}→${m.recipient} ${m.kind}] ${m.body.replace(/\s+/g, ' ').slice(0, 400)}`));
      if (d.runs.length) lines.push('', 'Runs:', ...d.runs.map((r) => `  run ${r.id} ${r.agent} ${r.status}${r.outcome ? `/${r.outcome}` : ''}${r.final_status ? ` → ${r.final_status}` : ''}${r.tokens_in != null ? `  tokens ${r.tokens_in}/${r.tokens_out}` : ''}${r.error ? `  ${r.error.slice(0, 160)}` : ''}`));
      console.log(lines.join('\n'));
      return;
    }
    case 'say': { const { store } = open(); store.userMessage(Number(pos[0]), pos.slice(1).join(' ')); console.log('sent'); return; }
    case 'approve': { const { store } = open(); console.log(fmtTask(store.userDecide(Number(pos[0]), true, pos.slice(1).join(' ')))); return; }
    case 'reject': { const { store } = open(); console.log(fmtTask(store.userDecide(Number(pos[0]), false, pos.slice(1).join(' ')))); return; }
    case 'done': { const { store } = open(); console.log(fmtTask(store.userDone(Number(pos[0]), pos.slice(1).join(' ')))); return; }
    case 'cancel': { const { store } = open(); console.log(fmtTask(store.userCancel(Number(pos[0])))); return; }
    case 'retry': { const { store } = open(); console.log(fmtTask(store.userRetry(Number(pos[0])))); return; }
    case 'reassign': { const { store } = open(); console.log(fmtTask(store.userReassign(Number(pos[0]), pos[1]))); return; }
    case 'pause': { const { store } = open(); store.setState('paused', '1'); store.tx(() => store.event('user', 'hub_paused', null, null, {})); console.log('paused: no new agent runs will start'); return; }
    case 'resume': { const { store } = open(); store.setState('paused', null); store.tx(() => store.event('user', 'hub_resumed', null, null, {})); console.log('resumed'); return; }
    case 'stop': return stop(opt);
    case 'tail': return tail(pos, opt);
    case 'install-startup': return installStartup(true);
    case 'uninstall-startup': return installStartup(false);
    case 'status': {
      const { store } = open();
      const lease = store.getState('lease');
      const h = lease ? JSON.parse(lease) : null;
      console.log(h && h.expires > Date.now() ? `hub running (pid ${h.pid})` : 'no hub running');
      if (store.getState('paused') === '1') console.log('launching is paused');
      for (const r of store.activeRuns()) console.log(`  run ${r.id}: ${r.agent} on task #${r.task_id} since ${new Date(r.started_at).toLocaleTimeString()}`);
      const counts = store.all('SELECT status, COUNT(*) AS n FROM tasks GROUP BY status');
      console.log(counts.map((c) => `${c.status} ${c.n}`).join(', ') || 'no tasks');
      return;
    }
    default: throw new Error(`unknown command "${cmd}"\n\n${HELP}`);
  }
}

async function stop(opt) {
  const { store } = open();
  const lease = store.getState('lease'); const h = lease ? JSON.parse(lease) : null;
  let port = null; try { port = Number(fs.readFileSync(path.join(dataDir(), 'port'), 'utf8')); } catch { /* none */ }
  store.close();
  if (!h || h.expires < Date.now()) { console.log('no hub running'); return; }
  if (!opt.kill && port) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/hub/stop`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub': '1' }, body: '{}' });
      if (r.ok) {
        for (let i = 0; i < 50; i++) { await new Promise((res) => setTimeout(res, 200)); try { process.kill(h.pid, 0); } catch { console.log('hub stopped'); return; } }
      }
    } catch { /* fall through to kill */ }
  }
  const { killTree } = await import('./lib/proc.mjs');
  killTree(h.pid);
  console.log(`hub process ${h.pid} and its agent runs ended; interrupted tasks are retried at the next start`);
}

async function tail(pos, opt) {
  const { readableLog } = await import('./lib/mcp.mjs');
  const { store } = open();
  const run = store.get('SELECT * FROM runs WHERE task_id=? ORDER BY id DESC LIMIT 1', Number(pos[0]));
  if (!run) throw new HubError(`task #${pos[0]} has no runs`);
  const file = path.join(dataDir(), 'runs', String(run.id), 'output.jsonl');
  let printed = 0;
  const show = () => {
    let raw = ''; try { raw = fs.readFileSync(file, 'utf8'); } catch { /* not yet */ }
    const lines = readableLog(raw);
    const from = printed ? printed : Math.max(0, lines.length - Number(opt.lines || 40));
    for (const l of lines.slice(from)) console.log(l);
    printed = lines.length;
  };
  console.log(`run ${run.id} of task #${run.task_id} by ${run.agent} (${run.status})`);
  show();
  if (!opt.follow) return;
  await new Promise(() => setInterval(() => { show(); const r = store.runRow(run.id); if (r && r.status !== 'running' && r.status !== 'starting') { show(); console.log(`run ended: ${r.status}`); process.exit(0); } }, 1000));
}

function installStartup(on) {
  const dir = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  const file = path.join(dir, 'agent-hub.cmd');
  if (!on) { fs.rmSync(file, { force: true }); console.log(`removed ${file}`); return; }
  const env = [process.env.HUB_CONFIG ? `set "HUB_CONFIG=${process.env.HUB_CONFIG}"` : '', process.env.HUB_DATA ? `set "HUB_DATA=${process.env.HUB_DATA}"` : ''].filter(Boolean);
  fs.writeFileSync(file, ['@echo off', ...env, `start "Agent Hub" /min "${process.execPath}" "${HUB_SCRIPT}" start`, ''].join('\r\n'));
  console.log(`installed ${file}\nThe hub starts minimized when you sign in. Undo with: hub uninstall-startup`);
}

function check() {
  const file = configPath();
  const config = loadConfig(file);
  console.log(`config ok: ${file}`);
  console.log(`folders agents may use: ${config.roots.join(', ')}`);
  for (const a of Object.values(config.agents)) {
    if (a.kind === 'fake') { console.log(`  ${a.id}: fake agent ${a.script}`); continue; }
    try {
      const r = resolveCommand(a.command || a.kind);
      const v = spawnSync(r.command, [...r.prefix, '--version'], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
      console.log(`  ${a.id}: ${(v.stdout || v.stderr || '').trim().split('\n')[0]}  (${r.prefix[0] || r.command})${a.enabled ? '' : '  [disabled]'}`);
    } catch (e) { console.log(`  ${a.id}: NOT FOUND (${e.message})`); process.exitCode = 1; }
  }
}

async function start(opt) {
  const { Watcher } = await import('./lib/watcher.mjs');
  const { startServer } = await import('./lib/server.mjs');
  const file = configPath();
  const config = loadConfig(file);
  const dir = dataDir();
  const store = new Store(dir, config, { check: true });
  const logFile = path.join(dir, 'hub.log');
  const log = (s) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); try { fs.appendFileSync(logFile, line + '\n'); } catch { /* ignore */ } };
  const watcher = new Watcher({ store, config, configFile: file, dataDir: dir, log, tickMs: Number(opt.tick || 1000) });
  const port = opt.port !== undefined ? Number(opt.port) : config.port;
  let closing = false; let srv = null;
  const shutdown = async (sig) => {
    if (closing) return; closing = true;
    log(`stopping (${sig})`);
    watcher.stop(sig);
    if (srv) await srv.close();
    store.close();
    process.exit(0);
  };
  // XT-13: the page's port is taken first, so a busy port fails before any agent can start.
  try { srv = await startServer({ store, watcher, config, log, port, onStop: shutdown }); } catch (e) {
    store.close();
    throw new Error(e.code === 'EADDRINUSE' ? `port ${port} is already in use on 127.0.0.1; is another hub running? (hub status) Or set "port" in the config.` : e.message);
  }
  try { watcher.start(); } catch (e) { await srv.close(); store.close(); throw e; }
  console.log(`Agent Hub running. Page: http://127.0.0.1:${srv.port}/   (Ctrl+C to stop)`);
  try { fs.writeFileSync(path.join(dir, 'port'), String(srv.port)); } catch { /* ignore */ }
  if (opt.open) spawnSync('cmd', ['/c', 'start', '', `http://127.0.0.1:${srv.port}/`], { windowsHide: true });
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGBREAK', () => shutdown('SIGBREAK'));
  process.on('message', (m) => { if (m === 'shutdown') shutdown('ipc'); });
  process.on('uncaughtException', (e) => { log(`uncaught: ${e.stack || e.message}`); });
}
