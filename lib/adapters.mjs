// Agent adapters: turn a run into a command line (AGT-1, AGT-6, AGT-7, SAF-3, CFG-2).
import fs from 'node:fs';
import path from 'node:path';
import { HUB_SCRIPT, FORBIDDEN } from './config.mjs';
import { resolveCommand } from './proc.mjs';

export const HUB_TOOL_NAMES = ['hub_get_task', 'hub_create_task', 'hub_ask', 'hub_note', 'hub_update_task', 'hub_read_log'];

// Variables of the session that started the hub that would confuse a child agent.
const STRIP_ENV = ['HUB_RUN_TOKEN', 'HUB_RUN_ID', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT', 'CLAUDE_CODE_SESSION_ID', 'CODEX_SANDBOX', 'CODEX_SANDBOX_NETWORK_DISABLED', 'CODEX_THREAD_ID'];

export function tomlValue(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(tomlValue).join(', ') + ']';
  if (v && typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => `${/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k)} = ${tomlValue(x)}`).join(', ') + '}';
  const s = String(v);
  if (!/['\r\n]/.test(s)) return `'${s}'`; // literal string: backslashes in Windows paths stay as they are
  return JSON.stringify(s);
}

function mcpServer(ctx) {
  return {
    command: process.execPath,
    args: [HUB_SCRIPT, 'mcp', '--run', String(ctx.run.id), '--data', ctx.dataDir, '--config', ctx.configFile],
    env: { HUB_RUN_TOKEN: ctx.run.token },
  };
}

function writeMcpConfig(ctx) {
  const file = path.join(ctx.runDir, 'mcp.json');
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { hub: { type: 'stdio', ...mcpServer(ctx) } } }, null, 2));
  return file;
}

// G-7: runs use each CLI's own sign-in. Keys and endpoints inherited from the shell (a user-level ANTHROPIC_API_KEY,
// or the plumbing of a Claude Code session the hub was started from) would silently switch billing; they pass only
// when the agent's own "env" in the config sets them.
const INHERITED_AUTH = /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|ANTHROPIC_BASE_URL|OPENAI_API_KEY|OPENAI_BASE_URL|CODEX_API_KEY|CLAUDE_AGENT_SDK_.*|CLAUDE_PID|CLAUDE_PREVIEW_.*|CLAUDE_CODE_(?!GIT_BASH_PATH$).*)$/;

function baseEnv(agent, runId) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (INHERITED_AUTH.test(k)) delete env[k];
  for (const k of STRIP_ENV) delete env[k];
  Object.assign(env, agent.env || {});
  env.HUB_AGENT_RUN = String(runId); // the hub CLI refuses user-only commands (approve, reject...) from agent runs (MB-09)
  return env;
}

function assertSafe(args) {
  for (const a of args) for (const f of FORBIDDEN) if (String(a).includes(f)) throw new Error(`refusing to start an agent with "${f}" (SAF-3)`);
}

/**
 * ctx = { agent, task, run, session, prompt, dataDir, configFile, runDir }
 * returns { command, args, env, cwd, stdin, parser, display }
 */
export function buildSpawn(ctx) {
  const { agent, task, session } = ctx;
  fs.mkdirSync(ctx.runDir, { recursive: true });
  fs.mkdirSync(task.workdir, { recursive: true });
  let resolved; let args;
  if (agent.kind === 'claude') {
    resolved = resolveCommand(agent.command || 'claude');
    const tools = [...HUB_TOOL_NAMES.map((n) => `mcp__hub__${n}`), ...(agent.allowedTools || [])];
    args = ['-p', '--output-format', 'stream-json', '--verbose',
      '--mcp-config', writeMcpConfig(ctx), '--strict-mcp-config',
      '--permission-mode', agent.permissionMode || 'dontAsk',
      '--allowedTools', tools.join(','),
      '--add-dir', task.workdir];
    if (agent.model) args.push('--model', agent.model);
    if (session) args.push('--resume', session);
    args.push(...(agent.extraArgs || []));
  } else if (agent.kind === 'codex') {
    resolved = resolveCommand(agent.command || 'codex');
    const s = mcpServer(ctx);
    const overrides = {
      'mcp_servers.hub.command': s.command,
      'mcp_servers.hub.args': s.args,
      'mcp_servers.hub.env': s.env,
      // codex exec runs with approval policy "never", which rejects MCP calls that would need approval.
      // Pre-approve only the hub's own token-scoped tools; shell commands keep the workspace-write sandbox.
      'mcp_servers.hub.default_tools_approval_mode': 'approve',
      sandbox_mode: 'workspace-write',
      ...(agent.codexConfig || {}),
    };
    const cflags = Object.entries(overrides).flatMap(([k, v]) => ['-c', `${k}=${tomlValue(v)}`]);
    const model = agent.model ? ['-m', agent.model] : [];
    args = session
      ? ['exec', 'resume', '--json', '--skip-git-repo-check', ...model, ...cflags, ...(agent.extraArgs || []), session, '-']
      : ['exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write', '-C', task.workdir, ...model, ...cflags, ...(agent.extraArgs || []), '-'];
  } else if (agent.kind === 'fake') {
    resolved = { command: process.execPath, prefix: [agent.script] };
    args = ['--mcp-config', writeMcpConfig(ctx), ...(session ? ['--resume', session] : []), ...(agent.extraArgs || [])];
  } else if (agent.kind === 'generic') {
    resolved = resolveCommand(agent.command);
    const vars = { workdir: task.workdir, mcpConfig: null, session: session || '', runId: String(ctx.run.id), taskId: String(task.id) };
    args = agent.args.map((a) => String(a).replace(/\{(\w+)\}/g, (m, k) => {
      if (k === 'mcpConfig') return (vars.mcpConfig ||= writeMcpConfig(ctx));
      return k in vars ? vars[k] : m;
    }));
  } else {
    throw new Error(`unknown agent kind ${agent.kind}`);
  }
  const fullArgs = [...resolved.prefix, ...args];
  assertSafe(fullArgs);
  const display = [resolved.command, ...fullArgs].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ').replace(ctx.run.token, '[token]');
  return { command: resolved.command, args: fullArgs, env: baseEnv(agent, ctx.run.id), cwd: task.workdir, stdin: ctx.prompt, parser: agent.parser, display };
}
