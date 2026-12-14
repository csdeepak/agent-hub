// Agent Hub page. Every piece of agent or user text is set with textContent (no HTML injection).
'use strict';
const $ = (id) => document.getElementById(id);
let S = null; let selected = null; let detail = null; let refreshTimer = null;

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

function toast(text) {
  const t = $('toast'); t.textContent = text; t.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = 'none'; }, 4500);
}

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Hub': '1' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

async function act(url, body, okText) {
  try { await api('POST', url, body || {}); if (okText) toast(okText); await refresh(); } catch (e) { toast(e.message); }
}

const ago = (ts) => { if (!ts) return ''; const s = Math.round((Date.now() - ts) / 1000); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : new Date(ts).toLocaleDateString(); };
const pill = (status) => h('span', { class: `pill s-${status}` }, status.replace(/_/g, ' '));
const fmtTok = (n) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

async function refresh() {
  try { S = await api('GET', '/api/state'); } catch (e) { $('conn').className = 'conn down'; $('conn').textContent = 'hub not reachable'; return; }
  renderHeader(); renderNeeds(); renderBoard(); renderAssignees();
  if (selected) await loadDetail(selected, false);
}

function scheduleRefresh() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 250); }

function renderHeader() {
  const box = $('agents'); box.replaceChildren();
  for (const a of S.agents) {
    const u = a.usage24h;
    const cls = ['agent', a.running ? 'busy' : '', a.pausedUntil ? 'paused' : ''].join(' ');
    box.append(h('span', { class: cls, title: `runs in the last hour: ${a.runsLastHour}/${a.runsPerHour}; tokens in/out (24 h): ${fmtTok(u?.tokens_in)}/${fmtTok(u?.tokens_out)}` },
      h('b', {}, a.id), ` ${a.running}/${a.concurrency} running · ${a.runsLastHour}/${a.runsPerHour} this hour`,
      a.pausedUntil ? h('span', {}, ` · paused until ${new Date(a.pausedUntil).toLocaleTimeString()} `, h('button', { onclick: () => act(`/api/agent/${a.id}/unpause`, {}, `${a.id} unpaused`) }, 'unpause')) : '',
      a.enabled ? '' : ' · disabled'));
  }
  $('pause').textContent = S.paused ? 'Resume launching' : 'Pause';
  $('pause').className = S.paused ? 'primary' : '';
}

function renderAssignees() {
  const sel = $('f-to'); if (sel.options.length) return;
  for (const a of S.agents) sel.append(h('option', { value: a.id }, a.id));
  sel.append(h('option', { value: 'user' }, 'me (user)'));
}

/** Approve every approval shown, each only if it still asks for exactly the text on screen. */
async function approveAll(list) {
  if (!confirm(`Approve all ${list.length} waiting tasks?\n\n${list.map((t) => `#${t.id} ${t.title}`).join('\n')}`)) return;
  try {
    const r = await api('POST', '/api/tasks/approve', { items: list.map((t) => ({ id: t.id, reason: t.status_reason || '' })) });
    toast(`approved ${r.approved.length}${r.skipped.length ? `; skipped ${r.skipped.map((s) => `#${s.id} (${s.reason})`).join(', ')}` : ''}`);
  } catch (e) { toast(e.message); }
  await refresh();
}

function renderNeeds() {
  const box = $('needs'); box.replaceChildren();
  const items = S.tasks.filter((t) => t.status === 'awaiting_approval' || t.status === 'needs_user' || (t.status === 'blocked' && !t.blocked_by_dep) || (t.assignee === 'user' && t.status === 'ready'));
  if (!items.length) { box.append(h('div', { class: 'empty' }, 'Nothing waiting for you.')); return; }
  const waiting = items.filter((t) => t.status === 'awaiting_approval').sort((a, b) => a.id - b.id);
  if (waiting.length > 1) box.append(h('div', { class: 'acts bulk' }, h('button', { class: 'primary', onclick: () => approveAll(waiting) }, `Approve all ${waiting.length}`)));
  for (const t of items.sort((a, b) => a.priority - b.priority || a.id - b.id)) {
    const kind = t.status === 'awaiting_approval' ? '' : t.assignee === 'user' ? 'you' : 'bad';
    const acts = [];
    if (t.status === 'awaiting_approval') {
      acts.push(h('button', { class: 'primary', onclick: () => act(`/api/task/${t.id}/approve`, { note: '' }, `approved #${t.id}`) }, 'Approve'));
      acts.push(h('button', { class: 'danger', onclick: () => { const note = prompt('Why reject? (sent to the agent)') ; if (note !== null) act(`/api/task/${t.id}/reject`, { note }, `rejected #${t.id}`); } }, 'Reject'));
    } else if (t.assignee === 'user') {
      acts.push(h('button', { class: 'primary', onclick: () => { const text = prompt(t.kind === 'question' ? 'Your answer:' : 'Result (what you did):'); if (text) act(`/api/task/${t.id}/done`, { text }, `#${t.id} done`); } }, t.kind === 'question' ? 'Answer' : 'Mark done'));
    } else {
      acts.push(h('button', { onclick: () => act(`/api/task/${t.id}/retry`, {}, `retrying #${t.id}`) }, 'Retry'));
      acts.push(h('button', { onclick: () => { const text = prompt('Message to the agent (it will be woken):'); if (text) act(`/api/task/${t.id}/message`, { text }, 'sent'); } }, 'Message'));
    }
    acts.push(h('button', { onclick: () => select(t.id) }, 'Open'));
    box.append(h('div', { class: `need ${kind}` },
      h('div', {}, h('span', { class: 'id' }, `#${t.id} `), pill(t.status), ' ', h('b', {}, t.title)),
      h('div', { class: 'why' }, t.status === 'awaiting_approval' ? `Approve exactly this: ${t.status_reason || ''}` : t.assignee === 'user' ? (t.kind === 'question' ? `Question: ${t.instructions}` : t.instructions || 'Assigned to you.') : (t.status_reason || '')),
      h('div', { class: 'acts' }, acts)));
  }
}

function renderBoard() {
  const box = $('board'); box.replaceChildren();
  if (!S.tasks.length) { box.append(h('div', { class: 'empty' }, 'No tasks yet. Add one on the left, or run: hub add "title" --to codex')); return; }
  const byParent = new Map();
  for (const t of S.tasks) { const k = t.parent_id || 0; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(t); }
  const ids = new Set(S.tasks.map((t) => t.id));
  const row = (t) => h('div', { class: `task ${selected === t.id ? 'sel' : ''}`, onclick: () => select(t.id) },
    h('span', { class: 'id' }, `#${t.id}`), h('span', { class: 't', title: t.title }, t.kind === 'question' ? `? ${t.title}` : t.title),
    h('span', {}, h('span', { class: `who ${t.assignee === 'user' ? 'you' : ''}` }, t.assignee === 'user' ? 'you' : t.assignee), ' ', pill(t.status)));
  const tree = (t, depth) => {
    const kids = (byParent.get(t.id) || []).sort((a, b) => a.id - b.id);
    return h('div', { class: depth ? '' : 'job' }, row(t), kids.length ? h('div', { class: 'kids' }, kids.map((k) => tree(k, depth + 1))) : null);
  };
  const roots = S.tasks.filter((t) => !t.parent_id || !ids.has(t.parent_id)).sort((a, b) => b.id - a.id);
  for (const t of roots) box.append(tree(t, 0));
}

async function select(id) { selected = id; renderBoard(); await loadDetail(id, true); }

async function loadDetail(id, scroll) {
  try { detail = await api('GET', `/api/task/${id}`); } catch (e) { $('detail-wrap').replaceChildren(h('div', { class: 'empty' }, e.message)); return; }
  renderDetail();
  if (scroll) $('detail-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderDetail() {
  const d = detail; const t = d.task; const wrap = $('detail-wrap'); wrap.replaceChildren();
  const files = (() => { try { return JSON.parse(t.artifacts || '[]'); } catch { return []; } })();
  wrap.append(h('h3', {}, `#${t.id} `, t.title));
  wrap.append(h('div', { class: 'meta' }, pill(t.status), ` assigned to ${t.assignee === 'user' ? 'you' : t.assignee} · job #${t.root_id}`,
    t.parent_id ? h('span', {}, ' · parent ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); select(t.parent_id); } }, `#${t.parent_id}`)) : '',
    ` · priority ${t.priority} · runs ${t.runs_count} · created ${ago(t.created_at)} by ${t.created_by}`));
  if (t.status_reason) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Status'), h('div', { class: 'pre' }, t.status_reason)));
  const acts = [];
  if (!['done', 'cancelled'].includes(t.status)) acts.push(h('button', { class: 'danger', onclick: () => confirm(`Cancel #${t.id} and its open subtasks?`) && act(`/api/task/${t.id}/cancel`, {}, `cancelled #${t.id}`) }, 'Cancel'));
  if (['blocked', 'needs_user'].includes(t.status) || (t.status === 'ready' && t.retry_at)) acts.push(h('button', { onclick: () => act(`/api/task/${t.id}/retry`, {}, 'retrying') }, 'Retry now'));
  if (['waiting', 'ready', 'blocked', 'needs_user'].includes(t.status)) {
    const sel = h('select', { style: 'width:auto' }, ...S.agents.map((a) => h('option', { value: a.id, selected: a.id === t.assignee }, a.id)), h('option', { value: 'user', selected: t.assignee === 'user' }, 'me'));
    acts.push(h('span', {}, sel, ' ', h('button', { onclick: () => act(`/api/task/${t.id}/reassign`, { agent: sel.value }, 'reassigned') }, 'Reassign')));
  }
  if (t.status !== 'cancelled') {
    const box = h('textarea', { placeholder: 'Message or instruction to the assignee. Finished or stuck tasks wake up for it.', style: 'min-height:54px' });
    wrap.append(h('div', { class: 'block' }, box, h('div', { style: 'margin-top:6px;display:flex;gap:6px;flex-wrap:wrap' },
      h('button', { class: 'primary', onclick: () => { if (box.value.trim()) act(`/api/task/${t.id}/message`, { text: box.value }, 'sent'); } }, 'Send'), acts)));
  }
  for (const a of d.approvals.filter((x) => x.status === 'pending')) {
    wrap.append(h('div', { class: 'need' }, h('b', {}, `${a.requested_by} asks for approval`), h('div', { class: 'why' }, a.description),
      h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => act(`/api/task/${t.id}/approve`, {}, 'approved') }, 'Approve'),
        h('button', { class: 'danger', onclick: () => { const note = prompt('Why reject?'); if (note !== null) act(`/api/task/${t.id}/reject`, { note }, 'rejected'); } }, 'Reject'))));
  }
  if (t.instructions) wrap.append(h('div', { class: 'block' }, h('h4', {}, t.kind === 'question' ? 'Question' : 'Instructions'), h('div', { class: 'pre' }, t.instructions)));
  if (t.acceptance) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Done when'), h('div', { class: 'pre' }, t.acceptance)));
  if (t.result || files.length) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Result'), t.result ? h('div', { class: 'pre' }, t.result) : '', files.length ? h('div', { class: 'mono' }, files.join('\n')) : ''));
  wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Folder'), h('div', { class: 'mono' }, t.workdir || '')));
  const list = (title, rows) => rows.length && wrap.append(h('div', { class: 'block' }, h('h4', {}, title), rows.map((x) => h('div', { class: 'task', onclick: () => select(x.id) },
    h('span', { class: 'id' }, `#${x.id}`), h('span', { class: 't' }, x.title), h('span', {}, h('span', { class: 'who' }, x.assignee), ' ', pill(x.status))))));
  list('Depends on', d.deps); list('Subtasks', d.children); list('Needed by', d.dependents);
  if (d.messages.length) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Messages'), d.messages.map((m) => h('div', { class: 'msg' },
    h('div', { class: 'h' }, `${m.sender} → ${m.recipient} · ${m.kind} · ${ago(m.created_at)}`), h('div', { class: 'b' }, m.body)))));
  if (d.runs.length) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'Runs'), h('table', {},
    h('tr', {}, ['run', 'agent', 'why', 'ended', 'tokens in/out', 'time', ''].map((x) => h('th', {}, x))),
    d.runs.map((r) => h('tr', {}, h('td', {}, r.id), h('td', {}, r.agent), h('td', {}, r.wake || ''),
      h('td', {}, `${r.status}${r.outcome ? ' / ' + r.outcome : ''}${r.final_status ? ' → ' + r.final_status : ''}${r.error ? ' · ' + r.error.slice(0, 120) : ''}`),
      h('td', {}, `${fmtTok(r.tokens_in)} / ${fmtTok(r.tokens_out)}`), h('td', {}, r.ended_at ? `${Math.round((r.ended_at - r.started_at) / 1000)} s` : ago(r.started_at)),
      h('td', {}, h('button', { onclick: () => showLog(r.id) }, 'log')))))));
  if (d.events.length) wrap.append(h('div', { class: 'block' }, h('h4', {}, 'History'), h('div', { class: 'feed' }, d.events.slice(-60).reverse().map(eventLine))));
}

async function showLog(runId) {
  try {
    const L = await api('GET', `/api/run/${runId}/log`);
    $('logbody').replaceChildren(h('h3', {}, `Run ${runId}`), h('h4', {}, 'Command'), h('div', { class: 'pre mono' }, L.command || '(none)'),
      h('h4', {}, 'Prompt'), h('div', { class: 'pre' }, L.prompt || '(none)'), h('h4', {}, 'Output (tail)'), h('div', { class: 'pre mono' }, L.output || '(none)'),
      L.stderr ? h('div', {}, h('h4', {}, 'Errors (tail)'), h('div', { class: 'pre mono' }, L.stderr)) : '');
    $('logdlg').showModal();
  } catch (e) { toast(e.message); }
}

function describe(e) {
  let d = {}; try { d = JSON.parse(e.data || '{}'); } catch { /* keep empty */ }
  switch (e.kind) {
    case 'status': return `#${e.task_id} ${d.from || 'new'} → ${d.to}${d.reason ? ` (${d.reason})` : ''}`;
    case 'task_created': return `#${e.task_id} created for ${d.assignee}: ${d.title}`;
    case 'run_start': return `${d.agent} started on #${e.task_id} (${d.wake || 'new'})`;
    case 'run_end': return `${d.agent} finished a run on #${e.task_id}: ${d.outcome}${d.exitCode != null ? ` ${d.exitCode}` : ''}`;
    case 'message': return `message on #${e.task_id} to ${d.recipient}: ${String(d.body || '').slice(0, 120)}`;
    case 'approval_requested': return `#${e.task_id} asks for approval: ${String(d.description || '').slice(0, 120)}`;
    case 'approval_decided': return `#${e.task_id} ${d.approved ? 'approved' : 'rejected'}`;
    case 'tool_call': return `${e.actor} ${d.tool} on #${e.task_id}${d.ok ? '' : ' (refused)'}`;
    case 'trigger': return `#${e.task_id} ready for ${d.agent} (${d.wake})`;
    case 'skipped': return `#${e.task_id} waiting: ${d.why}`;
    case 'agent_paused': return `${d.agent} paused after a usage limit`;
    default: return `${e.kind}${e.task_id ? ` #${e.task_id}` : ''}`;
  }
}

const eventLine = (e) => h('div', {}, h('span', { class: 'at' }, new Date(e.at).toLocaleTimeString()), describe(e));

function connect() {
  const es = new EventSource(`/api/events?since=${S ? S.lastSeq : 0}`);
  es.onopen = () => { $('conn').className = 'conn live'; $('conn').textContent = 'live'; };
  es.onerror = () => { $('conn').className = 'conn down'; $('conn').textContent = 'reconnecting…'; };
  es.onmessage = (m) => {
    let e; try { e = JSON.parse(m.data); } catch { return; }
    const feed = $('feed'); feed.prepend(eventLine(e));
    while (feed.childNodes.length > 200) feed.lastChild.remove();
    scheduleRefresh();
  };
}

$('new').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const after = $('f-after').value.split(/[\s,]+/).map((s) => s.replace(/^#/, '')).filter(Boolean).map(Number);
  try {
    const t = await api('POST', '/api/tasks', { title: $('f-title').value, assignee: $('f-to').value, priority: Number($('f-pri').value), dependsOn: after,
      instructions: $('f-do').value, acceptance: $('f-accept').value, needsApproval: $('f-appr').checked });
    toast(`created #${t.id} (${t.status})`);
    $('new').reset();
    await refresh(); select(t.id);
  } catch (e) { toast(e.message); }
});

$('pause').addEventListener('click', () => act(S && S.paused ? '/api/hub/resume' : '/api/hub/pause', {}, S && S.paused ? 'launching resumed' : 'paused: no new runs will start'));

(async () => {
  await refresh();
  try {
    const recent = await api('GET', '/api/state');
    if (recent.tasks.length) select(recent.tasks[0].id);
  } catch { /* ignore */ }
  connect();
  setInterval(() => { if (S) { renderHeader(); } }, 15000);
})();
