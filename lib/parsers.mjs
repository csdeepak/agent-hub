// Output parsers: session id, last message, token use and failure flags from each CLI's stream (TOK-9, REL-6, OBS-4).
const RATE = /usage limit|rate[ _-]?limit|too many requests|\b429\b|quota exceeded|limit reached|try again (?:later|in|at)|overloaded/i;
const AUTH = /not logged in|please (?:run )?\/?login|log in again|invalid api key|authentication (?:failed|error)|unauthori[sz]ed|\b401\b|token (?:has )?expired|codex login|sign in|credit balance is too low|insufficient (?:credit|funds|balance)|billing/i;

class Base {
  constructor() { this.sessionId = null; this.lastMessage = null; this.usage = { in: null, out: null, cost: null }; this.flags = { rateLimit: false, auth: false }; this.errors = []; this.toolCalls = 0; }
  checkError(text) {
    const s = String(text || '');
    if (!s) return;
    this.errors.push(s.slice(0, 500));
    if (RATE.test(s)) this.flags.rateLimit = true;
    if (AUTH.test(s)) this.flags.auth = true;
  }
  feed() {}
  get error() { return this.errors.length ? this.errors[this.errors.length - 1] : null; }
}

/** claude -p --output-format stream-json --verbose */
class ClaudeParser extends Base {
  feed(line) {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (m.session_id && !this.sessionId) this.sessionId = m.session_id;
    if (m.type === 'system' && m.subtype === 'init' && m.session_id) this.sessionId = m.session_id;
    if (m.type === 'assistant' && m.message?.content) {
      const text = m.message.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
      if (text) this.lastMessage = text;
      this.toolCalls += m.message.content.filter((c) => c.type === 'tool_use').length;
      if (m.error) this.checkError(typeof m.error === 'string' ? m.error : JSON.stringify(m.error));
    }
    if (m.type === 'result') {
      if (m.session_id) this.sessionId = m.session_id;
      const u = m.usage || {};
      const inTok = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      this.usage = { in: inTok || null, out: u.output_tokens ?? null, cost: m.total_cost_usd ?? null };
      if (typeof m.result === 'string' && m.result.trim()) this.lastMessage = m.result.trim();
      if (m.is_error || (m.subtype && m.subtype !== 'success')) this.checkError(m.result || m.subtype || 'error');
    }
    if (m.type === 'error') this.checkError(m.message || m.error?.message || JSON.stringify(m));
  }
}

/** codex exec --json */
class CodexParser extends Base {
  feed(line) {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (m.type === 'thread.started' && m.thread_id) this.sessionId = m.thread_id;
    if (m.type === 'session.created' && m.session_id) this.sessionId = m.session_id;
    if (m.type === 'item.completed' && m.item) {
      if ((m.item.type === 'agent_message' || m.item.item_type === 'assistant_message') && m.item.text) this.lastMessage = String(m.item.text).trim();
      if (m.item.type === 'mcp_tool_call') this.toolCalls++;
      if (m.item.type === 'error' && m.item.message) this.checkError(m.item.message);
    }
    if (m.type === 'turn.completed' && m.usage) {
      const u = m.usage;
      this.usage = { in: (this.usage.in || 0) + (u.input_tokens || 0), out: (this.usage.out || 0) + (u.output_tokens || 0), cost: null };
    }
    if (m.type === 'turn.failed') this.checkError(m.error?.message || JSON.stringify(m.error || m));
    if (m.type === 'error') this.checkError(m.message || JSON.stringify(m));
  }
}

class PlainParser extends Base {
  feed(line) { const s = String(line).trim(); if (s) this.lastMessage = s; }
}

export function makeParser(kind) {
  if (kind === 'codex-jsonl') return new CodexParser();
  if (kind === 'plain-text') return new PlainParser();
  return new ClaudeParser();
}
