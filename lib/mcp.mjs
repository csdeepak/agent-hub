// The hub tool server: an MCP stdio server that each agent run starts (AGT-1, AGT-2, SAF-1, SAF-6).
// Identity comes from the run the watcher created (run id + secret token), never from what the agent says.
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import { Store, HubError } from './store.mjs';
import { loadConfig } from './config.mjs';
import { taskText } from './prompt.mjs';

const PROTOCOL = '2025-06-18';

export const TOOLS = [
  {
    name: 'hub_get_task',
    annotations: { readOnlyHint: true, openWorldHint: false },
    description: 'Read a task in your job: instructions, status, results of its dependencies and subtasks, and messages. Defaults to your own task.',
    inputSchema: { type: 'object', properties: { task_id: { type: 'integer', description: 'Task id; omit for your own task' } }, additionalProperties: false },
  },
  {
    name: 'hub_create_task',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Create a subtask of your task for yourself, another agent or "user". Then call hub_update_task with action "wait_children" and stop; you are woken when subtasks finish.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        instructions: { type: 'string' },
        assignee: { type: 'string', description: 'Agent id or "user"' },
        acceptance: { type: 'string', description: 'How to tell it is done' },
        depends_on: { type: 'array', items: { type: 'integer' }, description: 'Task ids in this job that must finish first' },
        priority: { type: 'integer', enum: [1, 2, 3], description: '1 high, 2 normal, 3 low' },
        needs_approval: { type: 'boolean', description: 'True if it does something public, irreversible or paid' },
        key: { type: 'string', description: 'Optional idempotency key: the same key returns the same task' },
      },
      required: ['title', 'instructions', 'assignee'],
      additionalProperties: false,
    },
  },
  {
    name: 'hub_ask',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Ask the other agent or "user" a question. Your task waits; stop after calling this. You are woken with the answer.',
    inputSchema: { type: 'object', properties: { to: { type: 'string' }, question: { type: 'string' } }, required: ['to', 'question'], additionalProperties: false },
  },
  {
    name: 'hub_note',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Post a short note on your task (or another task in your job) for the user and the other agents. Does not wake anyone.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, task_id: { type: 'integer' } }, required: ['text'], additionalProperties: false },
  },
  {
    name: 'hub_update_task',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Report on your task. "progress" any time. End every run with exactly one final action: "done" (summary <= 300 words + files), "blocked" (reason), "wait_children", or "request_approval" (exact description of the public/irreversible/paid step). Then stop.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['progress', 'done', 'blocked', 'wait_children', 'request_approval'] },
        summary: { type: 'string' },
        files: { type: 'array', items: { type: 'string' }, description: 'Files you produced (paths in your folder)' },
        reason: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'hub_read_log',
    annotations: { readOnlyHint: true, openWorldHint: false },
    description: 'Read the latest output of a run on a task in your job (for example the other agent\'s live run). Capped to the last lines.',
    inputSchema: { type: 'object', properties: { task_id: { type: 'integer' }, lines: { type: 'integer', description: 'Default 40, at most 200' } }, required: ['task_id'], additionalProperties: false },
  },
];

/** Readable text from a run's raw output: agent messages and tool calls, not the JSON wrapping (TOK, OBS-6). */
export function readableLog(raw) {
  const out = [];
  for (const line of String(raw).split('\n')) {
    if (!line.trim()) continue;
    let m; try { m = JSON.parse(line); } catch { out.push(line.slice(0, 500)); continue; }
    if (m.type === 'assistant' && m.message?.content) {
      for (const c of m.message.content) {
        if (c.type === 'text' && c.text?.trim()) out.push(c.text.trim().slice(0, 1000));
        else if (c.type === 'tool_use') out.push(`[tool ${c.name}]`);
      }
    } else if (m.type === 'item.completed' && m.item) {
      if (m.item.text) out.push(String(m.item.text).slice(0, 1000));
      else if (m.item.type === 'command_execution') out.push(`[command] ${String(m.item.command || '').slice(0, 300)}`);
      else if (m.item.type === 'mcp_tool_call') out.push(`[tool ${m.item.tool || m.item.name || ''}]`);
      else if (m.item.type === 'file_change') out.push('[file change]');
    } else if (m.type === 'result' && typeof m.result === 'string') out.push(`[result] ${m.result.slice(0, 1000)}`);
  }
  return out;
}

/** Runs one tool call against the store. Returns { text, isError }. Exported for tests. */
export function callTool(store, ctx, name, args = {}) {
  try {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new HubError('arguments must be an object');
    switch (name) {
      case 'hub_get_task': {
        store.verifyRun(ctx);
        const id = args.task_id != null ? Number(args.task_id) : ctx.taskId;
        const mine = store.task(ctx.taskId); const other = store.task(id);
        if (!other) throw new HubError(`task #${id} not found`, 'not_found');
        if (other.root_id !== mine.root_id) throw new HubError(`task #${id} belongs to another job`, 'identity');
        return { text: taskText(store, id) };
      }
      case 'hub_create_task': {
        const t = store.agentCreateTask(ctx, args);
        return { text: `Created task #${t.id} [${t.status}] for ${t.assignee}: "${t.title}". When all your subtasks exist, call hub_update_task with action "wait_children" and stop.` };
      }
      case 'hub_ask': {
        const q = store.agentAsk(ctx, args);
        return { text: `Question sent as task #${q.id} to ${q.assignee}. Your task now waits for the answer. Stop now; you will be woken with it.` };
      }
      case 'hub_note': {
        const id = store.agentNote(ctx, args);
        return { text: `Note #${id} posted.` };
      }
      case 'hub_read_log': {
        store.verifyRun(ctx);
        const id = Number(args.task_id);
        const mine = store.task(ctx.taskId); const other = store.task(id);
        if (!other) throw new HubError(`task #${id} not found`, 'not_found');
        if (other.root_id !== mine.root_id) throw new HubError(`task #${id} belongs to another job`, 'identity');
        const run = store.get('SELECT * FROM runs WHERE task_id=? ORDER BY id DESC LIMIT 1', id);
        if (!run) return { text: `task #${id} has no runs yet` };
        const n = Math.min(200, Math.max(1, Number(args.lines) || 40));
        let raw = '';
        try {
          const file = path.join(store.dir, 'runs', String(run.id), 'output.jsonl');
          const size = fs.statSync(file).size;
          const fd = fs.openSync(file, 'r'); const len = Math.min(size, 256 * 1024); const buf = Buffer.alloc(len);
          fs.readSync(fd, buf, 0, len, size - len); fs.closeSync(fd);
          raw = buf.toString('utf8');
        } catch { /* no output yet */ }
        const lines = readableLog(raw).slice(-n);
        const text = lines.join('\n').slice(-12000);
        return { text: `Run ${run.id} of task #${id} by ${run.agent} (${run.status}${run.outcome ? `, ${run.outcome}` : ''}), last ${lines.length} lines:\n${text || '(no output yet)'}` };
      }
      case 'hub_update_task': {
        if (args.task_id != null && Number(args.task_id) !== ctx.taskId) throw new HubError('you can only update your own task; use hub_note to comment on another task');
        const r = store.agentUpdate(ctx, args);
        if (args.action === 'progress') return { text: 'Progress noted.' };
        return { text: `Task #${ctx.taskId} is now ${r.status}. This run is finished: stop now.` };
      }
      default:
        throw new HubError(`unknown tool ${name}`);
    }
  } catch (e) {
    if (e instanceof HubError) return { text: `Refused: ${e.message}`, isError: true };
    return { text: `Hub error: ${e.message}`, isError: true };
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  return out;
}

/** Entry point for `node hub.mjs mcp --run <id>`; token in HUB_RUN_TOKEN (or --token). */
export function serve(argv = []) {
  const a = parseArgs(argv);
  if (a.data) process.env.HUB_DATA = a.data;
  if (a.config) process.env.HUB_CONFIG = a.config;
  const runId = Number(a.run || process.env.HUB_RUN_ID);
  const token = process.env.HUB_RUN_TOKEN || a.token || '';
  let store = null; let ctx = null; let startError = null;
  try {
    store = new Store(undefined, loadConfig());
    const run = store.runRow(runId);
    if (!run || run.token !== token) throw new Error('this tool server was not started by the hub for a valid run');
    ctx = { runId, token, agent: run.agent, taskId: run.task_id };
    store.tx(() => store.event(ctx.agent, 'tool_server_started', ctx.taskId, ctx.runId, { pid: process.pid }));
  } catch (e) {
    startError = e.message;
    try { store?.tx(() => store.event('watcher', 'tool_server_refused', null, Number.isFinite(runId) ? runId : null, { error: e.message })); } catch { /* no store */ }
  }

  const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); return; }
    const reply = (result) => { if (msg.id !== undefined && msg.id !== null) send({ jsonrpc: '2.0', id: msg.id, result }); };
    const fail = (code, message) => { if (msg.id !== undefined && msg.id !== null) send({ jsonrpc: '2.0', id: msg.id, error: { code, message } }); };
    switch (msg.method) {
      case 'initialize':
        reply({ protocolVersion: msg.params?.protocolVersion || PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'agent-hub', version: '1.0.0' },
          instructions: 'Agent Hub task board. End every run with one final hub_update_task call.' });
        break;
      case 'ping': reply({}); break;
      case 'tools/list': reply({ tools: TOOLS }); break;
      case 'tools/call': {
        if (startError) { reply({ content: [{ type: 'text', text: `Hub error: ${startError}` }], isError: true }); break; }
        const name = msg.params?.name; const args = msg.params?.arguments || {};
        const r = callTool(store, ctx, name, args);
        try { store.tx(() => store.event(ctx.agent, 'tool_call', ctx.taskId, ctx.runId, { tool: name, ok: !r.isError, error: r.isError ? r.text.slice(0, 300) : undefined })); } catch { /* logging must not break the call */ }
        reply({ content: [{ type: 'text', text: r.text }], isError: !!r.isError });
        break;
      }
      case 'resources/list': reply({ resources: [] }); break;
      case 'prompts/list': reply({ prompts: [] }); break;
      default:
        if (msg.method && msg.method.startsWith('notifications/')) break;
        fail(-32601, `method not found: ${msg.method}`);
    }
  });
  rl.on('close', () => { if (store) store.close(); process.exit(0); });
}
