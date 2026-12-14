// Local web page and API (OBS-1..7, SEC: 127.0.0.1 only, Host/Origin checks, custom header on writes).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { HUB_ROOT } from './config.mjs';
import { HubError } from './store.mjs';
import { redact } from './redact.mjs';

const PUBLIC = path.join(HUB_ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const MAX_BODY = 256 * 1024;

export function startServer({ store, watcher, config, log = () => {}, port = config.port, onStop = null }) {
  let actualPort = port;
  const allowedHost = (h) => { const hp = String(h || '').toLowerCase(); return hp === `127.0.0.1:${actualPort}` || hp === `localhost:${actualPort}`; };
  const clients = new Set();

  const send = (res, status, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'" });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size <= MAX_BODY) chunks.push(c); });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(new HubError(`request is too large (${Math.round(size / 1024)} KB; the limit is ${MAX_BODY / 1024} KB). Put large content in a file and reference its path.`, 'too_large'));
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new HubError('body is not valid JSON')); }
    });
    req.on('error', reject);
  });

  const state = () => {
    const since = Date.now() - 24 * 3600 * 1000;
    const usage = store.usageSince(since);
    const agents = Object.values(config.agents).map((a) => ({
      id: a.id, kind: a.kind, enabled: a.enabled, concurrency: a.concurrency, runsPerHour: a.runsPerHour,
      running: watcher ? [...watcher.procs.values()].filter((p) => p.agent === a.id).length : 0,
      runsLastHour: store.runsStartedSince(a.id, Date.now() - 3600 * 1000),
      pausedUntil: watcher ? watcher.agentPausedUntil(a.id) || null : null,
      usage24h: usage.find((u) => u.agent === a.id) || null,
    }));
    return { paused: store.getState('paused') === '1', agents, tasks: store.listTasks({ limit: 400 }), lastSeq: store.lastSeq(), limits: store.limits, now: Date.now() };
  };

  const routes = [
    ['GET', /^\/api\/state$/, () => state()],
    ['GET', /^\/api\/task\/(\d+)$/, (m) => store.taskDetail(Number(m[1])) || Promise.reject(new HubError('not found', 'not_found'))],
    ['GET', /^\/api\/run\/(\d+)\/log$/, (m) => {
      const run = store.runRow(Number(m[1]));
      if (!run) throw new HubError('not found', 'not_found');
      const dir = path.join(store.dir, 'runs', String(run.id));
      const tail = (f, n) => { try { const s = fs.readFileSync(path.join(dir, f), 'utf8'); return redact(s.slice(-n)); } catch { return ''; } };
      return { run, output: tail('output.jsonl', 60000), stderr: tail('stderr.txt', 8000), prompt: tail('prompt.txt', 20000), command: tail('command.txt', 4000) };
    }],
    ['POST', /^\/api\/tasks$/, (m, b) => store.createTask({ title: b.title, instructions: b.instructions, acceptance: b.acceptance, assignee: b.assignee, priority: b.priority, dependsOn: b.dependsOn, parentId: b.parentId, needsApproval: b.needsApproval, workdir: b.workdir, scenario: b.scenario, clientKey: b.clientKey }, 'user')],
    ['POST', /^\/api\/task\/(\d+)\/cancel$/, (m) => store.userCancel(Number(m[1]))],
    ['POST', /^\/api\/task\/(\d+)\/retry$/, (m) => store.userRetry(Number(m[1]))],
    ['POST', /^\/api\/task\/(\d+)\/reassign$/, (m, b) => store.userReassign(Number(m[1]), String(b.agent || ''))],
    ['POST', /^\/api\/task\/(\d+)\/approve$/, (m, b) => store.userDecide(Number(m[1]), true, b.note || '')],
    ['POST', /^\/api\/tasks\/approve$/, (m, b) => store.userApproveMany(b.items, b.note || '')],
    ['POST', /^\/api\/task\/(\d+)\/reject$/, (m, b) => store.userDecide(Number(m[1]), false, b.note || '')],
    ['POST', /^\/api\/task\/(\d+)\/message$/, (m, b) => ({ id: store.userMessage(Number(m[1]), b.text) })],
    ['POST', /^\/api\/task\/(\d+)\/done$/, (m, b) => store.userDone(Number(m[1]), b.text)],
    ['POST', /^\/api\/task\/(\d+)\/deps$/, (m, b) => store.addDeps(Number(m[1]), (b.ids || []).map(Number))],
    ['POST', /^\/api\/hub\/pause$/, () => { store.setState('paused', '1'); store.tx(() => store.event('user', 'hub_paused', null, null, {})); return { paused: true }; }],
    ['POST', /^\/api\/hub\/resume$/, () => { store.setState('paused', null); store.tx(() => store.event('user', 'hub_resumed', null, null, {})); return { paused: false }; }],
    ['POST', /^\/api\/agent\/([a-z0-9_-]+)\/unpause$/, (m) => { store.setState(`pause:${m[1]}`, null); store.tx(() => store.event('user', 'agent_unpaused', null, null, { agent: m[1] })); return { ok: true }; }],
    ['POST', /^\/api\/hub\/stop$/, () => { if (!onStop) throw new HubError('stop is not available'); setTimeout(() => onStop('hub stop'), 50); return { stopping: true }; }],
  ];

  const server = http.createServer(async (req, res) => {
    try {
      if (!allowedHost(req.headers.host)) return send(res, 421, { error: 'wrong host' });
      const url = new URL(req.url, `http://127.0.0.1:${actualPort}`);
      if (req.method === 'POST') {
        if (req.headers['x-hub'] !== '1') return send(res, 403, { error: 'missing X-Hub header' });
        const origin = req.headers.origin;
        if (origin && origin !== `http://127.0.0.1:${actualPort}` && origin !== `http://localhost:${actualPort}`) return send(res, 403, { error: 'cross-origin request refused' });
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'use application/json' });
      }
      if (req.method === 'GET' && url.pathname === '/api/events') return sse(req, res, url);
      for (const [method, re, fn] of routes) {
        const m = url.pathname.match(re);
        if (!m || method !== req.method) continue;
        const body = method === 'POST' ? await readBody(req) : null;
        const result = await fn(m, body || {});
        if (method === 'POST') watcher?.poke();
        return send(res, 200, result ?? { ok: true });
      }
      if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^[a-z0-9_-]+\.(html|js|css|svg)$/i.test(file)) return send(res, 404, { error: 'not found' });
      const full = path.join(PUBLIC, file);
      if (!fs.existsSync(full)) return send(res, 404, { error: 'not found' });
      return send(res, 200, fs.readFileSync(full), TYPES[path.extname(full)] || 'application/octet-stream');
    } catch (e) {
      const code = e instanceof HubError ? (e.code === 'not_found' ? 404 : e.code === 'too_large' ? 413 : 409) : 500;
      if (code === 500) log(`http error: ${e.stack || e.message}`);
      return send(res, code, { error: e.message });
    }
  });

  function sse(req, res, url) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Content-Type-Options': 'nosniff' });
    let seq = Number(req.headers['last-event-id'] || url.searchParams.get('since') || store.lastSeq());
    const c = { res };
    const pump = () => {
      try {
        const evs = store.eventsSince(seq, 200);
        for (const e of evs) { res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`); seq = e.seq; }
        if (!evs.length) res.write(': ping\n\n');
      } catch (e) { log(`sse error: ${e.message}`); }
    };
    c.timer = setInterval(pump, 700);
    clients.add(c);
    pump();
    req.on('close', () => { clearInterval(c.timer); clients.delete(c); });
  }

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      actualPort = server.address().port;
      log(`page: http://127.0.0.1:${actualPort}/`);
      resolve({ server, port: actualPort, close: () => new Promise((r) => { for (const c of clients) { clearInterval(c.timer); c.res.end(); } server.close(() => r()); server.closeAllConnections?.(); }) });
    });
  });
}
