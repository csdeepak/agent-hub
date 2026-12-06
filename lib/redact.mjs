// SAF-5: remove secrets before anything is stored, logged or shown.
const PATTERNS = [
  /sk-ant-[A-Za-z0-9_-]{10,}/g,                       // Anthropic keys
  /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}/g,       // OpenAI keys
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,                     // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,                             // AWS access key ids
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,                   // Slack tokens
  /\bAIza[0-9A-Za-z_-]{35}\b/g,                        // Google API keys
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWTs
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];
// key=value or key: value forms; the value stops at whitespace, quotes, commas and semicolons so JSON stays valid.
const ASSIGN = /\b(password|passwd|pwd|secret|client_secret|api[_-]?key|access[_-]?token|auth[_-]?token|bearer)(\s*[:=]\s*|\s+)(?!\[REDACTED\])([^\s"'\\,;]{4,})/gi;

export function redact(text) {
  if (text == null) return text;
  let s = String(text);
  for (const p of PATTERNS) s = s.replace(p, '[REDACTED]');
  s = s.replace(ASSIGN, (_m, k, sep) => `${k}${sep}[REDACTED]`);
  return s;
}
