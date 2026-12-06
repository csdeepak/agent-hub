// Config loading and validation (CFG-1..5, SAF-3, SAF-4).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HUB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HUB_SCRIPT = path.join(HUB_ROOT, 'hub.mjs');
export const dataDir = () => path.resolve(process.env.HUB_DATA || path.join(HUB_ROOT, 'data'));
export const configPath = () => path.resolve(process.env.HUB_CONFIG || path.join(HUB_ROOT, 'hub.config.json'));

// SAF-3: flags that switch off an agent's sandbox or permission checks. Never allowed.
export const FORBIDDEN = [
  '--dangerously-bypass-approvals-and-sandbox',
  '--dangerously-skip-permissions',
  '--dangerously-bypass-hook-trust',
  'bypassPermissions',
  'danger-full-access',
];

export const DEFAULT_LIMITS = {
  perTaskRuns: 4,          // TOK-5
  perTaskMessages: 8,      // TOK-5 / TOK-8
  maxChildren: 8,          // DEP-6
  maxDepth: 3,             // DEP-6
  runTimeoutMin: 20,       // TOK-6
  promptKB: 6,             // AGT-4
  maxAttempts: 3,          // REL-6
  retryDelaysSec: [60, 300, 900],
  totalConcurrency: 6,     // NFR-4
  logCapMB: 20,            // REL-7
  resultWords: 300,        // DEP-8
  rateLimitPauseMin: 30,   // REL-6
};

const AGENT_DEFAULTS = { concurrency: 2, runsPerHour: 10, enabled: true, env: {}, allowedTools: [], extraArgs: [] };
const KINDS = ['claude', 'codex', 'fake', 'generic'];
const PARSERS = ['claude-stream-json', 'codex-jsonl', 'plain-text'];

function walkStrings(value, fn) {
  if (typeof value === 'string') fn(value);
  else if (Array.isArray(value)) value.forEach((v) => walkStrings(v, fn));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => walkStrings(v, fn));
}

export function isUnder(child, roots) {
  const norm = (p) => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
  const c = norm(child);
  return roots.some((r) => { const rr = norm(r); return c === rr || c.startsWith(rr + path.sep); });
}

/** Returns a normalized config or throws an Error listing every problem. */
export function validateConfig(raw, baseDir = HUB_ROOT) {
  const problems = [];
  if (!raw || typeof raw !== 'object') throw new Error('config must be a JSON object');
  const cfg = {
    port: raw.port ?? 4317,
    roots: (raw.roots && raw.roots.length ? raw.roots : [path.join(HUB_ROOT, 'work')]).map((r) => path.resolve(baseDir, r)),
    limits: { ...DEFAULT_LIMITS, ...(raw.limits || {}) },
    agents: {},
    profiles: raw.profiles || {},
  };
  if (!Number.isInteger(cfg.port) || cfg.port < 0 || cfg.port > 65535) problems.push(`port must be 0-65535 (got ${raw.port})`);
  for (const [k, v] of Object.entries(cfg.limits)) {
    if (k === 'retryDelaysSec') { if (!Array.isArray(v) || !v.every((n) => typeof n === 'number' && n >= 0)) problems.push('limits.retryDelaysSec must be an array of seconds'); }
    else if (typeof v !== 'number' || !(v >= 0)) problems.push(`limits.${k} must be a non-negative number`);
  }
  const agents = raw.agents || {};
  if (!Object.keys(agents).length) problems.push('config needs at least one agent');
  for (const [id, a] of Object.entries(agents)) {
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(id) || id === 'user' || id === 'watcher' || id === 'all') problems.push(`agent id "${id}" is not allowed`);
    const agent = { ...AGENT_DEFAULTS, ...a, id };
    if (!KINDS.includes(agent.kind)) problems.push(`agent ${id}: kind must be one of ${KINDS.join(', ')}`);
    agent.parser = agent.parser || (agent.kind === 'codex' ? 'codex-jsonl' : agent.kind === 'generic' ? 'plain-text' : 'claude-stream-json');
    if (!PARSERS.includes(agent.parser)) problems.push(`agent ${id}: parser must be one of ${PARSERS.join(', ')}`);
    if (agent.kind === 'generic' && !Array.isArray(agent.args)) problems.push(`agent ${id}: a generic agent needs an args array`);
    if (agent.kind === 'fake' && !agent.script) problems.push(`agent ${id}: a fake agent needs a script`);
    if (agent.script) agent.script = path.resolve(baseDir, agent.script);
    walkStrings(a, (s) => {
      for (const f of FORBIDDEN) if (s.includes(f)) problems.push(`agent ${id}: "${f}" is forbidden (it turns off the agent's sandbox or permission checks)`);
    });
    if (agent.permissionMode && agent.permissionMode !== 'dontAsk' && agent.permissionMode !== 'acceptEdits' && agent.permissionMode !== 'default' && agent.permissionMode !== 'plan') {
      problems.push(`agent ${id}: permissionMode "${agent.permissionMode}" is not allowed`);
    }
    for (const n of ['concurrency', 'runsPerHour']) if (!Number.isInteger(agent[n]) || agent[n] < 0) problems.push(`agent ${id}: ${n} must be a whole number`);
    cfg.agents[id] = agent;
  }
  walkStrings(cfg.profiles, (s) => { for (const f of FORBIDDEN) if (s.includes(f)) problems.push(`profiles: "${f}" is forbidden`); });
  if (problems.length) { const e = new Error('invalid config:\n  ' + problems.join('\n  ')); e.problems = problems; throw e; }
  return cfg;
}

export function loadConfig(file = configPath()) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  let raw;
  try { raw = JSON.parse(text); } catch (e) { throw new Error(`config ${file} is not valid JSON: ${e.message}`); }
  return validateConfig(raw, path.dirname(file));
}
