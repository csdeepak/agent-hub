// The hub store: one SQLite database, every state change in one transaction (REL-1, REL-2, SAF-8).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir, isUnder, DEFAULT_LIMITS, HUB_ROOT } from './config.mjs';
import { redact } from './redact.mjs';
import { sleepSync } from './proc.mjs';

export const STATUSES = ['waiting', 'ready', 'running', 'done', 'blocked', 'needs_user', 'waiting_children', 'waiting_answer', 'awaiting_approval', 'cancelled'];
export const SETTLED = new Set(['done', 'cancelled', 'blocked', 'needs_user']);
const FAILED_DEP = new Set(['blocked', 'needs_user', 'cancelled']);
export const ACTIVE_RUN = new Set(['starting', 'running']);
export const FINAL_ACTIONS = ['done', 'blocked', 'wait_children', 'request_approval'];

// The task lifecycle (requirements: "Data model and task lifecycle"). INV-8 replays events against this.
export const ALLOWED = {
  null: ['waiting', 'ready', 'blocked'],
  waiting: ['ready', 'blocked', 'cancelled'],
  ready: ['running', 'cancelled', 'waiting', 'needs_user', 'done'],
  running: ['done', 'blocked', 'needs_user', 'waiting_children', 'waiting_answer', 'awaiting_approval', 'ready', 'cancelled'],
  waiting_children: ['ready', 'cancelled'],
  waiting_answer: ['ready', 'cancelled'],
  awaiting_approval: ['ready', 'cancelled'],
  blocked: ['ready', 'waiting', 'cancelled', 'done'],
  needs_user: ['ready', 'waiting', 'cancelled', 'done'],
  done: ['ready'],
  cancelled: [],
};

const MAX = { title: 200, instructions: 64 * 1024, acceptance: 8 * 1024, message: 64 * 1024, files: 50 };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  root_id INTEGER, parent_id INTEGER REFERENCES tasks(id),
  kind TEXT NOT NULL DEFAULT 'task',
  title TEXT NOT NULL, instructions TEXT NOT NULL DEFAULT '', acceptance TEXT NOT NULL DEFAULT '',
  assignee TEXT NOT NULL, status TEXT NOT NULL, status_reason TEXT, blocked_by_dep INTEGER NOT NULL DEFAULT 0,
  priority INTEGER NOT NULL DEFAULT 2, workdir TEXT, rootdir TEXT, profile TEXT, scenario TEXT,
  needs_approval INTEGER NOT NULL DEFAULT 0, result TEXT, artifacts TEXT,
  wake TEXT, retry_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0, runs_count INTEGER NOT NULL DEFAULT 0,
  depth INTEGER NOT NULL DEFAULT 0, sessions TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL, client_key TEXT UNIQUE, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status, priority, id);
CREATE INDEX IF NOT EXISTS tasks_parent ON tasks(parent_id);
CREATE INDEX IF NOT EXISTS tasks_root ON tasks(root_id);
CREATE TABLE IF NOT EXISTS task_deps (
  task_id INTEGER NOT NULL REFERENCES tasks(id), depends_on_id INTEGER NOT NULL REFERENCES tasks(id),
  PRIMARY KEY (task_id, depends_on_id)
);
CREATE INDEX IF NOT EXISTS deps_rev ON task_deps(depends_on_id);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id),
  sender TEXT NOT NULL, recipient TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, delivered_run_id INTEGER
);
CREATE INDEX IF NOT EXISTS messages_task ON messages(task_id, id);
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id), agent TEXT NOT NULL,
  token TEXT NOT NULL, status TEXT NOT NULL, wake TEXT, session_id TEXT, pid INTEGER,
  started_at INTEGER NOT NULL, ended_at INTEGER, exit_code INTEGER, outcome TEXT, final_status TEXT,
  tokens_in INTEGER, tokens_out INTEGER, cost REAL, log_path TEXT, error TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_run ON runs(task_id) WHERE status IN ('starting','running');
CREATE INDEX IF NOT EXISTS runs_agent ON runs(agent, started_at);
CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id), requested_by TEXT NOT NULL,
  description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created_at INTEGER NOT NULL, decided_at INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, kind TEXT NOT NULL,
  task_id INTEGER, run_id INTEGER, data TEXT
);
CREATE INDEX IF NOT EXISTS events_task ON events(task_id, seq);
CREATE TRIGGER IF NOT EXISTS events_append_only_u BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_append_only_d BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TABLE IF NOT EXISTS hub_state (key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER);
`;

export class HubError extends Error {
  constructor(message, code = 'refused') { super(message); this.code = code; }
}

const isBusy = (e) => e && (e.errcode === 5 || e.errcode === 6 || /database is locked|SQLITE_BUSY|database table is locked/i.test(String(e.message)));
const now = () => Date.now();
const nn = (v) => (v === undefined ? null : v);
export const countWords = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export class Store {
  constructor(dir = dataDir(), config = null, { check = false } = {}) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'hub.db');
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA busy_timeout = 2000');
    if (check && fs.statSync(this.file).size > 0) {
      // XT-14: refuse a damaged database and name the newest backup.
      let ok = false; let why = '';
      try { const r = this.db.prepare('PRAGMA quick_check').all(); ok = r.length === 1 && Object.values(r[0])[0] === 'ok'; why = ok ? '' : JSON.stringify(r).slice(0, 300); } catch (e) { why = e.message; }
      if (!ok) {
        try { this.db.close(); } catch { /* ignore */ }
        const b = Store.latestBackup(dir);
        throw new Error(`the hub database ${this.file} is damaged (${why}). ${b ? `The newest backup is ${b}: stop the hub, then copy it over hub.db.` : 'There is no backup.'}`);
      }
    }
    this.retry(() => this.db.exec('PRAGMA journal_mode = WAL'));
    this.db.exec('PRAGMA synchronous = NORMAL');
    this.db.exec('PRAGMA foreign_keys = ON');
    this.cache = new Map();
    this.depth = 0;
    this.config = config;
    this.tx(() => {
      this.db.exec(SCHEMA);
      const v = this.db.prepare(`SELECT value FROM meta WHERE key='schema'`).get();
      if (!v) this.db.prepare(`INSERT INTO meta (key, value) VALUES ('schema', '1')`).run();
    });
  }

  close() { try { this.db.close(); } catch { /* already closed */ } }

  static latestBackup(dir) {
    try {
      const b = path.join(dir, 'backups');
      const files = fs.readdirSync(b).filter((f) => /^hub-.*\.db$/.test(f)).sort();
      return files.length ? path.join(b, files[files.length - 1]) : null;
    } catch { return null; }
  }

  /** A copy of the database; keeps the newest `keep` copies (SK-01). */
  backup(keep = 7) {
    const b = path.join(this.dir, 'backups');
    fs.mkdirSync(b, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
    const file = path.join(b, `hub-${stamp}.db`);
    if (fs.existsSync(file)) return file;
    this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const files = fs.readdirSync(b).filter((f) => /^hub-.*\.db$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - keep))) { try { fs.rmSync(path.join(b, f)); } catch { /* ignore */ } }
    return file;
  }
  get limits() { return { ...DEFAULT_LIMITS, ...(this.config?.limits || {}) }; }
  agentIds() { return Object.keys(this.config?.agents || {}); }
  workRoot() { return (this.config?.roots && this.config.roots[0]) || path.join(HUB_ROOT, 'work'); }

  q(sql) { let s = this.cache.get(sql); if (!s) { s = this.db.prepare(sql); this.cache.set(sql, s); } return s; }
  get(sql, ...p) { return this.q(sql).get(...p.map(nn)); }
  all(sql, ...p) { return this.q(sql).all(...p.map(nn)); }
  run(sql, ...p) { return this.q(sql).run(...p.map(nn)); }

  retry(fn) {
    for (let i = 0; ; i++) {
      try { return fn(); } catch (e) { if (isBusy(e) && i < 100) { sleepSync(10 + Math.random() * 90); continue; } throw e; }
    }
  }

  /** BEGIN IMMEDIATE with retries, so SQLITE_BUSY never reaches a caller (ST-01). Nested calls join the outer transaction. */
  tx(fn) {
    if (this.depth > 0) { this.depth++; try { return fn(); } finally { this.depth--; } }
    for (let attempt = 0; ; attempt++) {
      try { this.db.exec('BEGIN IMMEDIATE'); } catch (e) {
        if (isBusy(e) && attempt < 100) { sleepSync(10 + Math.random() * 90); continue; }
        throw e;
      }
      this.depth = 1;
      try {
        const r = fn();
        this.db.exec('COMMIT');
        return r;
      } catch (e) {
        try { this.db.exec('ROLLBACK'); } catch { /* nothing to roll back */ }
        if (isBusy(e) && attempt < 100) { sleepSync(10 + Math.random() * 90); continue; }
        throw e;
      } finally { this.depth = 0; }
    }
  }

  // ---------- reads ----------
  task(id) { return this.get('SELECT * FROM tasks WHERE id=?', Number(id)); }
  runRow(id) { return this.get('SELECT * FROM runs WHERE id=?', Number(id)); }
  activeRun(taskId) { return this.get(`SELECT * FROM runs WHERE task_id=? AND status IN ('starting','running')`, Number(taskId)); }
  activeRuns() { return this.all(`SELECT r.*, t.status AS task_status, t.workdir AS workdir FROM runs r JOIN tasks t ON t.id=r.task_id WHERE r.status IN ('starting','running')`); }
  children(id) { return this.all('SELECT * FROM tasks WHERE parent_id=? ORDER BY id', Number(id)); }
  depsOf(id) { return this.all('SELECT t.* FROM task_deps d JOIN tasks t ON t.id=d.depends_on_id WHERE d.task_id=? ORDER BY t.id', Number(id)); }
  dependents(id) { return this.all('SELECT t.* FROM task_deps d JOIN tasks t ON t.id=d.task_id WHERE d.depends_on_id=? ORDER BY t.id', Number(id)); }
  readyCandidates() { return this.all(`SELECT * FROM tasks WHERE status='ready' AND assignee != 'user' ORDER BY priority, id LIMIT 500`); }
  runsStartedSince(agent, ts) { return this.get('SELECT COUNT(*) AS n FROM runs WHERE agent=? AND started_at>=?', agent, ts).n; }
  messagesFor(taskId, limit = 200) { return this.all('SELECT * FROM (SELECT * FROM messages WHERE task_id=? ORDER BY id DESC LIMIT ?) ORDER BY id', Number(taskId), limit); }
  eventsSince(seq, limit = 500) { return this.all('SELECT * FROM events WHERE seq>? ORDER BY seq LIMIT ?', Number(seq), limit); }
  lastSeq() { return this.get('SELECT COALESCE(MAX(seq),0) AS s FROM events').s; }
  pendingApproval(taskId) { return this.get(`SELECT * FROM approvals WHERE task_id=? AND status='pending' ORDER BY id DESC LIMIT 1`, Number(taskId)); }
  approved(taskId) { return !!this.get(`SELECT 1 FROM approvals WHERE task_id=? AND status='approved' LIMIT 1`, Number(taskId)); }
  sessions(task) { try { return JSON.parse(task.sessions || '{}'); } catch { return {}; } }

  getState(key) { const r = this.get('SELECT value FROM hub_state WHERE key=?', key); return r ? r.value : null; }
  setState(key, value) {
    this.tx(() => {
      if (value == null) this.run('DELETE FROM hub_state WHERE key=?', key);
      else this.run('INSERT INTO hub_state (key, value, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at', key, String(value), now());
    });
  }

  listTasks({ status, assignee, parent, root, limit = 500 } = {}) {
    const where = []; const p = [];
    if (status) { where.push('status=?'); p.push(status); }
    if (assignee) { where.push('assignee=?'); p.push(assignee); }
    if (parent != null) { where.push('parent_id=?'); p.push(Number(parent)); }
    if (root != null) { where.push('root_id=?'); p.push(Number(root)); }
    p.push(limit);
    return this.all(`SELECT * FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`, ...p);
  }

  taskDetail(id) {
    const t = this.task(id);
    if (!t) return null;
    return {
      task: t,
      deps: this.depsOf(id),
      dependents: this.dependents(id),
      children: this.children(id),
      messages: this.messagesFor(id),
      runs: this.all('SELECT * FROM runs WHERE task_id=? ORDER BY id', Number(id)),
      approvals: this.all('SELECT * FROM approvals WHERE task_id=? ORDER BY id', Number(id)),
      events: this.all('SELECT * FROM (SELECT * FROM events WHERE task_id=? ORDER BY seq DESC LIMIT 300) ORDER BY seq', Number(id)),
    };
  }

  // ---------- internal writes (call inside tx) ----------
  event(actor, kind, taskId, runId, data) {
    this.run('INSERT INTO events (at, actor, kind, task_id, run_id, data) VALUES (?,?,?,?,?,?)',
      now(), actor, kind, taskId ?? null, runId ?? null, data == null ? null : redact(JSON.stringify(data)));
  }

  _message(taskId, sender, recipient, kind, body) {
    body = String(body ?? '');
    if (!body.trim()) throw new HubError('a message cannot be empty');
    if (body.length > MAX.message) throw new HubError(`message is too long (${body.length} characters; the limit is ${MAX.message}). Put large content in a file and send its path.`);
    const r = this.run('INSERT INTO messages (task_id, sender, recipient, kind, body, created_at) VALUES (?,?,?,?,?,?)',
      taskId, sender, recipient, kind, redact(body), now());
    this.event(sender, 'message', taskId, null, { id: Number(r.lastInsertRowid), recipient, kind, body: redact(body).slice(0, 2000) });
    return Number(r.lastInsertRowid);
  }

  _setStatus(id, to, { actor = 'watcher', reason = null, wake = null, blockedByDep = false, runId = null, retryAt = null } = {}) {
    const t = this.task(id);
    if (!t) throw new HubError(`task #${id} not found`, 'not_found');
    if (t.status === to && to !== 'ready') return t;
    if (!(ALLOWED[t.status] || []).includes(to)) throw new HubError(`task #${id} cannot go from ${t.status} to ${to}`, 'bad_transition');
    this.run('UPDATE tasks SET status=?, status_reason=?, blocked_by_dep=?, wake=?, retry_at=?, updated_at=? WHERE id=?',
      to, reason ? redact(reason) : null, blockedByDep ? 1 : 0, to === 'ready' ? wake : null, to === 'ready' ? retryAt : null, now(), id);
    this.event(actor, 'status', id, runId, { from: t.status, to, reason });
    if (to === 'ready' && t.assignee !== 'user') this.event(actor, 'trigger', id, runId, { wake, agent: t.assignee, retryAt });
    this._cascade(t, to);
    return this.task(id);
  }

  _cascade(t, to) {
    if (to === 'done') {
      for (const d of this.dependents(t.id)) {
        if (d.status === 'waiting' || (d.status === 'blocked' && d.blocked_by_dep)) {
          const deps = this.depsOf(d.id);
          if (deps.every((x) => x.status === 'done')) this._setStatus(d.id, 'ready', { wake: 'deps' });
          else if (d.status === 'blocked' && !deps.some((x) => FAILED_DEP.has(x.status))) this._setStatus(d.id, 'waiting');
        }
      }
    }
    if (FAILED_DEP.has(to)) {
      for (const d of this.dependents(t.id)) {
        if (d.status === 'waiting') this._setStatus(d.id, 'blocked', { reason: `dependency #${t.id} is ${to}`, blockedByDep: true });
      }
    }
    if (to === 'cancelled') {
      for (const c of this.children(t.id)) {
        if (c.status !== 'done' && c.status !== 'cancelled') this._setStatus(c.id, 'cancelled', { reason: `parent #${t.id} was cancelled` });
      }
      this.run(`UPDATE approvals SET status='cancelled', decided_at=? WHERE task_id=? AND status='pending'`, now(), t.id);
    }
    if (SETTLED.has(to) && t.parent_id) this.checkParent(t.parent_id);
  }

  /** Fan-in (DEP-5) and answers (DEP-7): wake a parent whose subtasks or questions have all settled. */
  checkParent(pid) {
    const p = this.task(pid);
    if (!p || this.activeRun(pid)) return; // the watcher checks again when that run ends
    if (p.status === 'waiting_children') {
      const kids = this.children(pid);
      if (kids.length && kids.every((k) => SETTLED.has(k.status))) this._setStatus(pid, 'ready', { wake: 'children' });
    } else if (p.status === 'waiting_answer') {
      const qs = this.children(pid).filter((k) => k.kind === 'question');
      if (qs.length && qs.every((k) => SETTLED.has(k.status))) this._setStatus(pid, 'ready', { wake: 'answer' });
    }
  }

  _reachable(fromId, targetId) {
    const seen = new Set(); const stack = [Number(fromId)];
    while (stack.length) {
      const id = stack.pop();
      if (id === Number(targetId)) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const r of this.all('SELECT depends_on_id AS d FROM task_deps WHERE task_id=?', id)) stack.push(r.d);
    }
    return false;
  }

  _checkWorkdir(dir) {
    const roots = this.config?.roots || [this.workRoot()];
    const full = path.resolve(dir);
    if (!isUnder(full, roots)) throw new HubError(`folder ${full} is outside the allowed roots (${roots.join(', ')})`);
    return full;
  }

  // ---------- task creation ----------
  createTask(input, actor = 'user', runId = null) {
    return this.tx(() => {
      const title = String(input.title ?? '').trim();
      if (!title) throw new HubError('a task needs a title');
      if (title.length > MAX.title) throw new HubError(`title is too long (limit ${MAX.title} characters)`);
      const instructions = String(input.instructions ?? '');
      if (instructions.length > MAX.instructions) throw new HubError(`instructions are too long (${instructions.length} characters; the limit is ${MAX.instructions}). Put large content in a file and reference its path.`);
      const acceptance = String(input.acceptance ?? '');
      if (acceptance.length > MAX.acceptance) throw new HubError(`acceptance criteria are too long (limit ${MAX.acceptance} characters)`);
      if (input.clientKey) {
        const ex = this.get('SELECT id FROM tasks WHERE client_key=?', input.clientKey);
        if (ex) return this.task(ex.id);
      }
      const assignee = String(input.assignee ?? '').trim();
      if (assignee !== 'user' && !this.agentIds().includes(assignee)) {
        throw new HubError(`unknown assignee "${assignee}"; use one of: ${[...this.agentIds(), 'user'].join(', ')}`);
      }
      const priority = Number(input.priority ?? 2);
      if (![1, 2, 3].includes(priority)) throw new HubError('priority must be 1, 2 or 3');
      const L = this.limits;
      let parent = null; let depth = 0;
      if (input.parentId != null) {
        parent = this.task(input.parentId);
        if (!parent) throw new HubError(`parent task #${input.parentId} not found`, 'not_found');
        if (parent.status === 'cancelled' || parent.status === 'done') throw new HubError(`parent task #${parent.id} is ${parent.status}`);
        depth = parent.depth + 1;
        if (depth > L.maxDepth) throw new HubError(`depth limit reached: subtasks may nest at most ${L.maxDepth} levels`);
        const n = this.get('SELECT COUNT(*) AS n FROM tasks WHERE parent_id=?', parent.id).n;
        if (n >= L.maxChildren) throw new HubError(`subtask limit reached: task #${parent.id} already has ${n} subtasks (limit ${L.maxChildren})`);
      }
      const deps = [...new Set((input.dependsOn || []).map(Number))];
      const depRows = [];
      for (const d of deps) {
        if (!Number.isInteger(d)) throw new HubError(`dependency "${d}" is not a task id`);
        const row = this.task(d);
        if (!row) throw new HubError(`dependency #${d} does not exist`, 'not_found');
        if (parent && row.root_id !== parent.root_id) throw new HubError(`dependency #${d} belongs to another job`);
        for (let a = parent; a; a = a.parent_id ? this.task(a.parent_id) : null) {
          if (a.id === d) throw new HubError(`a subtask cannot depend on its parent or an ancestor (#${d}); that would deadlock`);
        }
        depRows.push(row);
      }
      let workdir = input.workdir ? this._checkWorkdir(input.workdir) : null;
      const ts = now();
      const r = this.run(`INSERT INTO tasks (parent_id, kind, title, instructions, acceptance, assignee, status, priority, profile, scenario,
        needs_approval, depth, created_by, client_key, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      parent ? parent.id : null, input.kind === 'question' ? 'question' : 'task', redact(title), redact(instructions), redact(acceptance), assignee, 'waiting',
      priority, input.profile || null, input.scenario || null, input.needsApproval ? 1 : 0, depth, actor, input.clientKey || null, ts, ts);
      const id = Number(r.lastInsertRowid);
      const rootId = parent ? parent.root_id : id;
      const rootdir = parent ? parent.rootdir : path.join(this.workRoot(), `T${id}`);
      if (!workdir) workdir = parent ? path.join(rootdir, `T${id}`) : rootdir;
      this.run('UPDATE tasks SET root_id=?, rootdir=?, workdir=? WHERE id=?', rootId, rootdir, workdir, id);
      for (const d of deps) this.run('INSERT INTO task_deps (task_id, depends_on_id) VALUES (?,?)', id, d);
      this.event(actor, 'task_created', id, runId, { title, assignee, parent: parent?.id ?? null, deps, priority, kind: input.kind || 'task' });
      let to; let opts = {};
      if (depRows.some((x) => FAILED_DEP.has(x.status))) { to = 'blocked'; opts = { reason: `dependency #${depRows.find((x) => FAILED_DEP.has(x.status)).id} is not done`, blockedByDep: true }; }
      else if (depRows.every((x) => x.status === 'done')) { to = 'ready'; opts = { wake: 'new' }; }
      else to = 'waiting';
      this.run('UPDATE tasks SET status=?, status_reason=?, blocked_by_dep=?, wake=? WHERE id=?', to, opts.reason || null, opts.blockedByDep ? 1 : 0, opts.wake || null, id);
      this.event(actor, 'status', id, runId, { from: null, to, reason: opts.reason || null });
      if (to === 'ready' && input.startAt && Number(input.startAt) > now()) this.run('UPDATE tasks SET retry_at=? WHERE id=?', Number(input.startAt), id);
      if (to === 'ready' && assignee !== 'user') this.event(actor, 'trigger', id, runId, { wake: 'new', agent: assignee, at: input.startAt || null });
      return this.task(id);
    });
  }

  /** FT-05: add dependencies later, refusing any cycle. */
  addDeps(taskId, depIds, actor = 'user') {
    return this.tx(() => {
      const t = this.task(taskId);
      if (!t) throw new HubError(`task #${taskId} not found`, 'not_found');
      if (!['waiting', 'ready', 'blocked'].includes(t.status)) throw new HubError(`cannot add dependencies to a task that is ${t.status}`);
      for (const d of depIds.map(Number)) {
        if (d === t.id) throw new HubError('a task cannot depend on itself');
        if (!this.task(d)) throw new HubError(`dependency #${d} does not exist`, 'not_found');
        if (this._reachable(d, t.id)) throw new HubError(`adding #${d} would create a dependency cycle`);
        this.run('INSERT OR IGNORE INTO task_deps (task_id, depends_on_id) VALUES (?,?)', t.id, d);
      }
      this.event(actor, 'deps_added', t.id, null, { deps: depIds });
      const deps = this.depsOf(t.id);
      if (t.status === 'ready' && !deps.every((x) => x.status === 'done')) this._setStatus(t.id, 'waiting', { actor });
      return this.task(t.id);
    });
  }

  // ---------- watcher operations ----------
  claim(taskId, agent) {
    return this.tx(() => {
      const t = this.task(taskId);
      if (!t || t.status !== 'ready' || t.assignee !== agent) return null;
      if (this.activeRun(taskId)) return null;
      if (t.runs_count >= this.limits.perTaskRuns) {
        this._setStatus(t.id, 'needs_user', { reason: `run limit reached (${t.runs_count} runs); retry to allow more` });
        return null;
      }
      const r = this.run('INSERT INTO runs (task_id, agent, token, status, wake, started_at) VALUES (?,?,?,?,?,?)',
        t.id, agent, crypto.randomBytes(16).toString('hex'), 'starting', t.wake, now());
      const runId = Number(r.lastInsertRowid);
      this.run('UPDATE tasks SET runs_count=runs_count+1 WHERE id=?', t.id);
      this._setStatus(t.id, 'running', { runId });
      this.event('watcher', 'run_start', t.id, runId, { agent, wake: t.wake });
      this.run('UPDATE messages SET delivered_run_id=? WHERE task_id=? AND delivered_run_id IS NULL AND sender != ?', runId, t.id, agent);
      return { task: this.task(t.id), run: this.runRow(runId), wake: t.wake, reason: t.status_reason };
    });
  }

  markRunning(runId, pid, logPath) {
    this.tx(() => this.run(`UPDATE runs SET status='running', pid=?, log_path=? WHERE id=? AND status='starting'`, pid ?? null, logPath ?? null, runId));
  }

  recordSession(runId, sessionId) {
    this.tx(() => {
      const run = this.runRow(runId);
      if (!run || run.session_id === sessionId) return;
      this.run('UPDATE runs SET session_id=? WHERE id=?', sessionId, runId);
      const t = this.task(run.task_id);
      const s = this.sessions(t); s[run.agent] = sessionId;
      this.run('UPDATE tasks SET sessions=? WHERE id=?', JSON.stringify(s), t.id);
    });
  }

  /** Ends a run and applies AGT-5 / REL-6 / TT-04 rules. outcome: exited | timeout | killed | interrupted | spawn_error | stopped */
  finishRun(runId, info = {}) {
    return this.tx(() => {
      const run = this.runRow(runId);
      if (!run || !ACTIVE_RUN.has(run.status)) return null;
      const { exitCode = null, outcome = 'exited', usage = {}, lastMessage = null, error = null, flags = {}, hubNow = now() } = info;
      const ok = outcome === 'exited' && exitCode === 0;
      this.run('UPDATE runs SET status=?, ended_at=?, exit_code=?, outcome=?, tokens_in=?, tokens_out=?, cost=?, error=? WHERE id=?',
        ok ? 'exited' : 'failed', now(), exitCode, outcome, usage.in ?? null, usage.out ?? null, usage.cost ?? null, error ? redact(String(error)).slice(0, 2000) : null, runId);
      this.event('watcher', 'run_end', run.task_id, runId, { agent: run.agent, outcome, exitCode, final: run.final_status, tokensIn: usage.in ?? null, tokensOut: usage.out ?? null, cost: usage.cost ?? null });
      const t = this.task(run.task_id);
      const L = this.limits;
      let decision = null;
      const describe = () => (outcome === 'exited' ? `exit code ${exitCode}` : outcome) + (error ? `: ${String(error).slice(0, 200)}` : '');
      if (t.status === 'running') {
        if (outcome === 'stopped') {
          this._setStatus(t.id, 'ready', { wake: 'retry', reason: 'the hub was stopped during this run', runId });
        } else if (flags.rateLimit) {
          this._setStatus(t.id, 'ready', { wake: 'retry', reason: `${run.agent} hit a usage limit`, runId });
          decision = 'rate_limit';
        } else if (flags.auth) {
          this._setStatus(t.id, 'needs_user', { reason: `${run.agent} is not signed in or has no credit (${String(error || '').slice(0, 160)}); fix that, unpause ${run.agent}, then retry`, runId });
          decision = 'auth';
        } else if (ok) {
          if (lastMessage) this._message(t.id, 'watcher', 'all', 'note', `${run.agent}'s run ended without a final update. Its last message: ${String(lastMessage).slice(0, 4000)}`);
          this._setStatus(t.id, 'needs_user', { reason: 'the agent ended without a final update', runId });
        } else {
          const attempts = t.attempts + 1;
          this.run('UPDATE tasks SET attempts=? WHERE id=?', attempts, t.id);
          if (attempts < L.maxAttempts) {
            const delays = L.retryDelaysSec;
            const delayMs = (delays[Math.min(attempts - 1, delays.length - 1)] ?? 60) * 1000;
            this._setStatus(t.id, 'ready', { wake: 'retry', reason: `attempt ${attempts} failed (${describe()}); retrying in ${Math.round(delayMs / 1000)} s`, retryAt: hubNow + delayMs, runId });
          } else {
            this._setStatus(t.id, 'needs_user', { reason: `failed ${attempts} times; last: ${describe()}`, runId });
          }
        }
      }
      const t2 = this.task(t.id);
      if (t2.status === 'done' || t2.status === 'needs_user' || (t2.status === 'blocked' && !t2.blocked_by_dep)) {
        const queued = this.get(`SELECT 1 AS x FROM messages WHERE task_id=? AND delivered_run_id IS NULL AND kind='instruction' LIMIT 1`, t.id);
        if (queued && t2.assignee !== 'user') this._setStatus(t.id, 'ready', { wake: 'message', runId });
      }
      this.checkParent(t.id);
      return { task: this.task(t.id), run: this.runRow(runId), decision };
    });
  }

  // ---------- agent operations (called by the tool server; identity comes from the watcher) ----------
  verifyRun(ctx) {
    const r = this.runRow(ctx.runId);
    if (!r || r.token !== ctx.token || r.agent !== ctx.agent || r.task_id !== ctx.taskId) throw new HubError('this tool server is not attached to a valid run', 'identity');
    if (!ACTIVE_RUN.has(r.status)) throw new HubError('this run has already ended; stop now', 'ended');
    return r;
  }

  _countAgentMessages(taskId) {
    return this.get(`SELECT COUNT(*) AS n FROM messages WHERE task_id=? AND sender NOT IN ('user','watcher') AND kind IN ('note','question')`, taskId).n;
  }

  _loopGuard(ctx, run, taskId, kind = 'note') {
    const L = this.limits;
    const t0 = this.task(taskId);
    // MB-06 / TOK-8: notes are limited per task, questions across the whole job (ping-pong spans many tasks).
    const jobQuestions = kind === 'question' ? this.get(`SELECT COUNT(*) AS n FROM messages m JOIN tasks t ON t.id=m.task_id WHERE t.root_id=? AND m.kind='question' AND m.sender NOT IN ('user','watcher')`, t0.root_id).n : 0;
    if (this._countAgentMessages(taskId) >= L.perTaskMessages || jobQuestions >= L.perTaskMessages) {
      const t = this.task(ctx.taskId);
      if (t.status === 'running' && !run.final_status) {
        this.run('UPDATE runs SET final_status=? WHERE id=?', 'needs_user', run.id);
        this._setStatus(t.id, 'needs_user', { actor: 'watcher', reason: `message limit reached (${L.perTaskMessages}); loop guard stopped this task`, runId: run.id });
      }
      this.event('watcher', 'refused', ctx.taskId, run.id, { agent: ctx.agent, reason: 'message limit' });
      // Returned, not thrown: the stop above must be committed before the agent is refused.
      return `message limit reached (${L.perTaskMessages} on task #${taskId}); the task now waits for the user. Stop now.`;
    }
    return null;
  }

  /** Runs fn inside a transaction; a loop-guard stop commits first, then the call is refused. */
  _guarded(fn) {
    const r = this.tx(() => fn());
    if (r && r.refused) throw new HubError(r.refused, 'limit');
    return r.value;
  }

  _sameJob(ctx, taskId) {
    const mine = this.task(ctx.taskId); const other = this.task(taskId);
    if (!other) throw new HubError(`task #${taskId} not found`, 'not_found');
    if (other.root_id !== mine.root_id) throw new HubError(`task #${taskId} belongs to another job`, 'identity');
    return other;
  }

  agentCreateTask(ctx, args) {
    return this.tx(() => {
      const run = this.verifyRun(ctx);
      if (run.final_status) throw new HubError(`this run already ended with ${run.final_status}; stop now`, 'ended');
      const deps = (args.depends_on || []).map(Number);
      for (const d of deps) this._sameJob(ctx, d);
      return this.createTask({
        title: args.title, instructions: args.instructions, acceptance: args.acceptance, assignee: args.assignee,
        priority: args.priority, dependsOn: deps, parentId: ctx.taskId, profile: args.profile, needsApproval: !!args.needs_approval,
        scenario: args.scenario, workdir: args.workdir, clientKey: args.key ? `run${run.id}:${String(args.key).slice(0, 100)}` : null,
      }, ctx.agent, run.id);
    });
  }

  agentAsk(ctx, args) {
    return this._guarded(() => {
      const run = this.verifyRun(ctx);
      if (run.final_status) throw new HubError(`this run already ended with ${run.final_status}; stop now`, 'ended');
      const to = String(args.to || '').trim();
      if (to === ctx.agent) throw new HubError('you cannot ask yourself; ask the other agent or "user"');
      if (to !== 'user' && !this.agentIds().includes(to)) throw new HubError(`unknown recipient "${to}"`);
      const question = String(args.question || '').trim();
      if (!question) throw new HubError('the question is empty');
      const refused = this._loopGuard(ctx, run, ctx.taskId, 'question');
      if (refused) return { refused };
      this._message(ctx.taskId, ctx.agent, to, 'question', question);
      const q = this.createTask({ title: `Question from ${ctx.agent}: ${question.replace(/\s+/g, ' ').slice(0, 80)}`, instructions: question, assignee: to, parentId: ctx.taskId, kind: 'question', scenario: args.scenario }, ctx.agent, run.id);
      this.run('UPDATE runs SET final_status=? WHERE id=?', 'waiting_answer', run.id);
      this._setStatus(ctx.taskId, 'waiting_answer', { actor: ctx.agent, reason: `asked ${to} (question #${q.id})`, runId: run.id });
      return { value: q };
    });
  }

  agentNote(ctx, args) {
    return this._guarded(() => {
      const run = this.verifyRun(ctx);
      const taskId = args.task_id != null ? this._sameJob(ctx, Number(args.task_id)).id : ctx.taskId;
      const refused = this._loopGuard(ctx, run, taskId);
      if (refused) return { refused };
      return { value: this._message(taskId, ctx.agent, 'all', 'note', args.text) };
    });
  }

  agentUpdate(ctx, args) {
    return this.tx(() => {
      const run = this.verifyRun(ctx);
      const action = String(args.action || '');
      const t = this.task(ctx.taskId);
      if (action === 'progress') {
        this.event(ctx.agent, 'progress', t.id, run.id, { summary: String(args.summary || '').slice(0, 2000) });
        return { ok: true };
      }
      if (!FINAL_ACTIONS.includes(action)) throw new HubError(`unknown action "${action}"; use progress, ${FINAL_ACTIONS.join(', ')}`);
      if (run.final_status) throw new HubError(`this run already ended with ${run.final_status}; stop now`, 'ended');
      if (t.status !== 'running') throw new HubError(`task #${t.id} is ${t.status}; stop now`, 'ended');
      if (action === 'done') {
        if (t.needs_approval && !this.approved(t.id)) throw new HubError('this task needs the user\'s approval first: call hub_update_task with action "request_approval", then stop');
        const files = (args.files || []).slice(0, MAX.files).map((f) => {
          const full = path.resolve(t.workdir, String(f));
          if (!isUnder(full, this.config?.roots || [this.workRoot()])) throw new HubError(`file ${full} is outside the allowed folders`);
          return full;
        });
        this.run('UPDATE tasks SET result=?, artifacts=? WHERE id=?', redact(String(args.summary || '')), JSON.stringify(files), t.id);
        this._setStatus(t.id, 'done', { actor: ctx.agent, runId: run.id });
      } else if (action === 'blocked') {
        const reason = String(args.reason || '').trim();
        if (!reason) throw new HubError('blocked needs a reason');
        this._setStatus(t.id, 'blocked', { actor: ctx.agent, reason, runId: run.id });
      } else if (action === 'wait_children') {
        const open = this.children(t.id).filter((c) => !SETTLED.has(c.status));
        if (!open.length) throw new HubError('there are no open subtasks; create subtasks first, or finish with done');
        this._setStatus(t.id, 'waiting_children', { actor: ctx.agent, reason: `waiting for ${open.length} subtask(s)`, runId: run.id });
      } else if (action === 'request_approval') {
        const description = String(args.description || '').trim();
        if (!description) throw new HubError('request_approval needs a description of exactly what will happen');
        this.run('INSERT INTO approvals (task_id, requested_by, description, created_at) VALUES (?,?,?,?)', t.id, ctx.agent, redact(description), now());
        this.event(ctx.agent, 'approval_requested', t.id, run.id, { description });
        this._setStatus(t.id, 'awaiting_approval', { actor: ctx.agent, reason: description, runId: run.id });
      }
      this.run('UPDATE runs SET final_status=? WHERE id=?', this.task(t.id).status, run.id);
      return { ok: true, status: this.task(t.id).status };
    });
  }

  // ---------- user operations ----------
  userCancel(id) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      if (t.status === 'done' || t.status === 'cancelled') throw new HubError(`task #${id} is already ${t.status}`);
      return this._setStatus(t.id, 'cancelled', { actor: 'user', reason: 'cancelled by the user' });
    });
  }

  userRetry(id) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      if (!['blocked', 'needs_user', 'ready'].includes(t.status)) throw new HubError(`task #${id} is ${t.status}; only blocked, needs_user or waiting-to-retry tasks can be retried`);
      if (t.status === 'ready' && !t.retry_at) throw new HubError(`task #${id} is already ready`);
      this.run('UPDATE tasks SET attempts=0, runs_count=0 WHERE id=?', t.id);
      const deps = this.depsOf(t.id);
      if (deps.every((x) => x.status === 'done')) return this._setStatus(t.id, 'ready', { actor: 'user', wake: 'retry', reason: 'retried by the user' });
      if (deps.some((x) => FAILED_DEP.has(x.status))) throw new HubError(`a dependency of #${id} is not done yet; retry that first`);
      return this._setStatus(t.id, 'waiting', { actor: 'user' });
    });
  }

  userReassign(id, agent) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      if (!['waiting', 'ready', 'blocked', 'needs_user'].includes(t.status)) throw new HubError(`task #${id} is ${t.status} and cannot be reassigned now`);
      if (agent !== 'user' && !this.agentIds().includes(agent)) throw new HubError(`unknown agent "${agent}"`);
      this.run('UPDATE tasks SET assignee=?, updated_at=? WHERE id=?', agent, now(), t.id);
      this.event('user', 'reassigned', t.id, null, { from: t.assignee, to: agent });
      if (t.status === 'ready' && agent !== 'user') this.event('user', 'trigger', t.id, null, { wake: t.wake, agent });
      return this.task(t.id);
    });
  }

  /** `expected` (optional): the approval text the user saw; refuse if the task now asks for something else. */
  userDecide(id, approve, note = '', expected) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      const a = this.pendingApproval(t.id);
      if (!a || t.status !== 'awaiting_approval') throw new HubError(`task #${id} has no approval waiting`);
      if (expected !== undefined && String(t.status_reason ?? '') !== String(expected)) throw new HubError(`task #${id} changed since you looked`);
      const r = this.run(`UPDATE approvals SET status=?, note=?, decided_at=? WHERE id=? AND status='pending'`, approve ? 'approved' : 'rejected', note || null, now(), a.id);
      if (r.changes !== 1) throw new HubError('this approval was already decided');
      this.event('user', 'approval_decided', t.id, null, { approval: a.id, approved: !!approve, note });
      this._message(t.id, 'user', t.assignee, 'decision', `${approve ? 'APPROVED' : 'REJECTED'}: ${a.description}${note ? `\nNote from the user: ${note}` : ''}`);
      return this._setStatus(t.id, 'ready', { actor: 'user', wake: 'approval' });
    });
  }

  /**
   * "Approve all" on the page: approve each listed task only if it still asks for exactly the text the user saw.
   * items: [{ id, reason }] where reason is the approval text shown. Each task is decided on its own; one refusal does not stop the rest.
   */
  userApproveMany(items, note = '') {
    if (!Array.isArray(items) || !items.length) throw new HubError('no tasks to approve');
    if (items.length > 100) throw new HubError('at most 100 approvals at once');
    const approved = []; const skipped = [];
    for (const it of items) {
      const id = Number(it?.id);
      try {
        if (!Number.isInteger(id) || id < 1) throw new HubError('not a task id');
        if (typeof it.reason !== 'string') throw new HubError('the approval text you saw is missing');
        this.userDecide(id, true, note, it.reason);
        approved.push(id);
      } catch (e) { skipped.push({ id: it?.id ?? null, reason: e.message }); }
    }
    return { approved, skipped };
  }

  userMessage(id, text) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      if (t.status === 'cancelled') throw new HubError(`task #${id} is cancelled`);
      const mid = this._message(t.id, 'user', t.assignee, 'instruction', text);
      if (t.assignee !== 'user' && (t.status === 'done' || t.status === 'needs_user' || (t.status === 'blocked' && !t.blocked_by_dep))) {
        this._setStatus(t.id, 'ready', { actor: 'user', wake: 'message' });
      }
      return mid;
    });
  }

  /** The user completes a task assigned to them (or answers a question), or closes a stuck agent task with a result. */
  userDone(id, text) {
    return this.tx(() => {
      const t = this.task(id);
      if (!t) throw new HubError(`task #${id} not found`, 'not_found');
      const okUser = t.assignee === 'user' && ['ready', 'blocked', 'needs_user'].includes(t.status);
      const okStuck = ['needs_user', 'blocked'].includes(t.status);
      if (!okUser && !okStuck) throw new HubError(`task #${id} is ${t.status}; you can only finish your own ready tasks or stuck tasks`);
      this.run('UPDATE tasks SET result=? WHERE id=?', redact(String(text || 'done by the user')), t.id);
      return this._setStatus(t.id, 'done', { actor: 'user', reason: 'finished by the user' });
    });
  }

  // ---------- lease (REL-5) ----------
  acquireLease(id, pid, ttlMs = 20000) {
    return this.tx(() => {
      const row = this.get(`SELECT value FROM hub_state WHERE key='lease'`);
      if (row) {
        const h = JSON.parse(row.value);
        if (h.id !== id && h.expires > now()) return h;
      }
      this.run(`INSERT INTO hub_state (key, value, updated_at) VALUES ('lease', ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
        JSON.stringify({ id, pid, expires: now() + ttlMs }), now());
      this.event('watcher', 'lease_acquired', null, null, { pid });
      return null;
    });
  }

  renewLease(id, ttlMs = 20000) {
    return this.tx(() => {
      const row = this.get(`SELECT value FROM hub_state WHERE key='lease'`);
      if (!row) return false;
      const h = JSON.parse(row.value);
      if (h.id !== id) return false;
      h.expires = now() + ttlMs;
      this.run(`UPDATE hub_state SET value=?, updated_at=? WHERE key='lease'`, JSON.stringify(h), now());
      return true;
    });
  }

  releaseLease(id) {
    this.tx(() => {
      const row = this.get(`SELECT value FROM hub_state WHERE key='lease'`);
      if (row && JSON.parse(row.value).id === id) this.run(`DELETE FROM hub_state WHERE key='lease'`);
    });
  }

  usageSince(ts) {
    return this.all('SELECT agent, COUNT(*) AS runs, SUM(tokens_in) AS tokens_in, SUM(tokens_out) AS tokens_out, SUM(cost) AS cost FROM runs WHERE started_at>=? GROUP BY agent', ts);
  }
}
