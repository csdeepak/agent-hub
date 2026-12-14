"""Shared parts of the read-only provider checks (handoff step 7) for LinkedIn, YouTube and Instagram.

ReadOnlyClient  an HTTP client that refuses every request not on its allow-list (method, host, path,
                query parameter names and fixed values). It never follows redirects and ignores proxies.
sign_in         opens the provider's own sign-in page in Deepak's browser and gets the answer back,
                either on a one-shot listener on this laptop's loopback address or, when a provider
                insists on an https redirect, from the address he pastes from the browser's address bar.
report helpers  the common report fields, saving a report to capability_checks, reading the latest.

Secrets never leave the provider modules: provider errors are redacted, calls are recorded without
their query strings, the sign-in code is registered for redaction, and the listener logs nothing.
"""

import base64
import getpass
import hashlib
import json
import os
import re
import secrets as _secrets
import socket
import threading
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import timeutil
from .db import utcnow
from .vault import get_logger, redact, register

log = get_logger()

TIMEOUT_S = 20
LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1")
LABEL = "LIVE READ-ONLY CHECK: nothing was posted"
PLATFORMS = ("linkedin", "instagram", "youtube")


class WriteBlocked(PermissionError):
    """A request that is not on the read-only list."""


class ProviderError(RuntimeError):
    """A provider answered with an error or could not be reached. The message is already redacted."""

    def __init__(self, message, status=None, body=None):
        super().__init__(message)
        self.status = status  # HTTP status, when there was an answer
        self.body = body      # the provider's JSON error body, when it sent one (may hold echoed values)


@dataclass(frozen=True)
class Call:
    """One allowed request. path is an exact string or a compiled pattern that must match in full."""

    method: str
    kind: str
    path: object
    params: frozenset = frozenset()  # query parameter names it may carry
    fixed: tuple = ()                # (name, value) pairs the query must carry exactly

    def matches(self, method: str, kind: str, path: str, query: dict) -> bool:
        if (method, kind) != (self.method, self.kind):
            return False
        same_path = self.path.fullmatch(path) if isinstance(self.path, re.Pattern) else path == self.path
        if not same_path or not set(query) <= set(self.params):
            return False
        return all(query.get(name) == value for name, value in self.fixed)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # a 3xx becomes an HTTPError; never follow a redirect to another host


class ReadOnlyClient:
    """HTTP client that can only make the calls on its allow-list."""

    provider = "the provider"
    error = ProviderError

    def __init__(self, bases: dict, calls):
        self.bases = dict(bases)  # kind -> "https://host[:port]"
        self.allowed = tuple(calls)
        self.calls = []           # (method, path): never the query string, which may hold a token
        self._opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())

    def _kinds(self, parsed) -> list:
        return [kind for kind, base in self.bases.items()
                if (parsed.scheme, parsed.netloc) == urllib.parse.urlsplit(base)[:2]]

    def _guard(self, method: str, url: str) -> None:
        parsed = urllib.parse.urlsplit(url)
        kinds = self._kinds(parsed)
        pairs = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
        query = dict(pairs)
        allowed = (len(query) == len(pairs) and not parsed.fragment
                   and any(call.matches(method, kind, parsed.path, query)
                           for call in self.allowed for kind in kinds))
        if not allowed:
            where = "/".join(kinds) if kinds else parsed.netloc
            raise WriteBlocked(f"step 7 is read-only: {method} {where}{parsed.path} is not allowed")
        if parsed.scheme != "https" and parsed.hostname not in LOOPBACK_HOSTS:
            raise WriteBlocked(f"{self.provider} calls must use HTTPS")

    def request(self, method: str, url: str, form=None, bearer=None, params=None) -> dict:
        if params:
            url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
        self._guard(method, url)
        path = urllib.parse.urlsplit(url).path
        data = urllib.parse.urlencode(form).encode("ascii") if form is not None else None
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Accept", "application/json")
        if data is not None:
            req.add_header("Content-Type", "application/x-www-form-urlencoded")
        if bearer:
            req.add_header("Authorization", f"Bearer {bearer}")
        self.calls.append((method, path))
        try:
            with self._opener.open(req, timeout=TIMEOUT_S) as resp:
                raw = resp.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")
            raise self.error(redact(f"{self.provider} returned HTTP {e.code} for {method} {path}: {text[:500]}"),
                             status=e.code, body=_json_or_none(text)) from None
        except urllib.error.URLError as e:
            raise self.error(redact(f"could not reach {self.provider}: {e.reason}")) from None
        except OSError as e:  # e.g. a read timeout
            raise self.error(redact(f"could not reach {self.provider}: {e}")) from None
        body = _json_or_none(raw or "{}")
        if body is None:
            raise self.error(f"{self.provider} answered {method} {path} with something that is not JSON")
        return body


def _json_or_none(text):
    try:
        return json.loads(text)
    except ValueError:
        return None


# sign-in --------------------------------------------------------------------------------------

def pkce_pair():
    """PKCE (RFC 7636) verifier and its S256 challenge."""
    verifier = _secrets.token_urlsafe(64)  # 86 characters, inside PKCE's 43 to 128
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return verifier, base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _same(a, b) -> bool:
    return _secrets.compare_digest(str(a).encode("utf-8"), str(b).encode("utf-8"))


def listens_locally(redirect: str) -> bool:
    """True when the redirect lands on a plain-http loopback address this process can listen on."""
    parsed = urllib.parse.urlsplit(redirect)
    return parsed.scheme == "http" and parsed.hostname in LOOPBACK_HOSTS and parsed.port is not None


class _Callback:
    """What the one-shot callback servers share: the expected path and state, and the first good answer."""

    def __init__(self, path: str, state: str):
        self.path, self.expected_state = path, state
        self.result, self.done, self.lock = None, threading.Event(), threading.Lock()


class _CallbackServer(ThreadingHTTPServer):
    daemon_threads = True


class _CallbackServer6(_CallbackServer):
    address_family = socket.AF_INET6


class _CallbackHandler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        parsed = urllib.parse.urlsplit(self.path)
        shared = self.server.shared
        if parsed.path != shared.path:
            self.send_error(404)
            return
        params = dict(urllib.parse.parse_qsl(parsed.query))
        if not _same(params.get("state", ""), shared.expected_state):
            # Not the answer to this sign-in (another page hitting the port): ignore it and keep waiting.
            self.send_error(400, "unknown sign-in state")
            return
        with shared.lock:
            if shared.result is None:
                shared.result = params
        ok = "code" in params and "error" not in params
        body = ("<h1>Signed in.</h1><p>You can close this tab and go back to the terminal.</p>" if ok else
                "<h1>Sign-in did not finish.</h1><p>Go back to the terminal for details.</p>")
        page = f"<!doctype html><meta charset=utf-8><title>Content system</title>{body}".encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.end_headers()
        self.wfile.write(page)
        shared.done.set()

    def log_message(self, *args):
        pass  # the query string holds the sign-in code; keep it out of the console


def _start_callback_servers(port: int, shared: _Callback, error_cls) -> list:
    """Listen on 127.0.0.1 and, when available, [::1]: browsers may try either for 'localhost'.
    Loopback only; nothing on the network can reach these."""
    try:
        servers = [_CallbackServer(("127.0.0.1", port), _CallbackHandler)]
    except OSError as e:
        raise error_cls(f"could not listen on 127.0.0.1:{port} for the sign-in answer ({e}); "
                        "close whatever uses that port and try again") from None
    try:
        servers.append(_CallbackServer6(("::1", port), _CallbackHandler))
    except OSError:
        pass  # no IPv6 loopback on this machine
    for server in servers:
        server.shared = shared
        threading.Thread(target=server.serve_forever, daemon=True).start()
    return servers


def ask_for_pasted_address(provider: str, redirect: str) -> str:
    print(f"After you approve, {provider} sends your browser to {redirect}")
    print("Nothing on this laptop answers there, so the browser shows an error page. That is expected.")
    return getpass.getpass("Copy the whole address from the browser's address bar and paste it here "
                           "(hidden while you paste): ")


def parse_pasted_address(text: str, redirect: str, error_cls=ProviderError) -> dict:
    got = urllib.parse.urlsplit((text or "").strip())
    want = urllib.parse.urlsplit(redirect)
    if (got.scheme, got.netloc, got.path or "/") != (want.scheme, want.netloc, want.path or "/"):
        # Do not echo the pasted text: it may hold the sign-in code.
        raise error_cls(f"that is not an address under {redirect}; nothing was stored")
    return dict(urllib.parse.parse_qsl(got.query))  # urlsplit already dropped any '#_' fragment


def sign_in(provider: str, auth_url: str, redirect: str, state: str, open_browser, timeout_s: int = 300,
            paste=None, error_cls=ProviderError) -> str:
    """Open the provider's sign-in page; return the sign-in code once the state is checked."""
    if listens_locally(redirect):
        parsed = urllib.parse.urlsplit(redirect)
        shared = _Callback(parsed.path or "/", state)
        servers = _start_callback_servers(parsed.port, shared, error_cls)
        try:
            open_browser(auth_url)
            if not shared.done.wait(timeout_s):
                raise error_cls(f"no answer from {provider}'s sign-in page within {timeout_s} s")
        finally:
            for server in servers:
                server.shutdown()
                server.server_close()
        params = shared.result or {}
    else:
        open_browser(auth_url)
        params = parse_pasted_address((paste or ask_for_pasted_address)(provider, redirect), redirect, error_cls)

    if not _same(params.get("state", ""), state):
        raise error_cls("the sign-in answer did not carry this session's state value; nothing was stored")
    if "error" in params or "error_reason" in params:
        raise error_cls(redact(f"{provider} sign-in stopped: {params.get('error') or params.get('error_reason')} "
                               f"({params.get('error_description', 'no description')})"))
    code = params.get("code", "").removesuffix("#_")
    if not code:
        raise error_cls(f"{provider} sent no sign-in code; nothing was stored")
    register(code)
    return code


# setup and storage ----------------------------------------------------------------------------

def save_app(store, name: str, client_id: str, client_secret: str):
    client_id, client_secret = (client_id or "").strip(), (client_secret or "").strip()
    if not client_id or not client_secret:
        raise ValueError("both the ID and the secret are needed")
    data = store.load(name)
    if data.get("client_id") != client_id:
        data = {}  # a different app: its old tokens are useless
    data.update(client_id=client_id, client_secret=client_secret, saved_at=utcnow())
    return store.save(name, data)


# reports --------------------------------------------------------------------------------------

def scopes(value) -> list:
    if not value:
        return []
    if isinstance(value, (list, tuple, set)):
        value = " ".join(value)
    return sorted({s for s in str(value).replace(",", " ").split() if s})


def iso(epoch) -> str:
    return datetime.fromtimestamp(int(epoch), timezone.utc).strftime(timeutil.UTC_FORMAT)


def epoch(value: str) -> float:
    return timeutil.parse_utc(value).timestamp()


def days_left(expires_at, now):
    if not expires_at:
        return None
    try:
        delta = timeutil.parse_utc(expires_at) - timeutil.parse_utc(now)
    except ValueError:
        return None
    return round(delta.total_seconds() / 86400, 1)


def base_report(platform: str, adapter: str, status: str, now: str, docs_reviewed: str) -> dict:
    return {
        "label": LABEL,
        "platform": platform,
        "adapter": adapter,
        "status": status,
        "checked_at": now,
        "checked_at_local": timeutil.utc_to_local(now),
        "docs_reviewed": docs_reviewed,
    }


def all_blocked(reason: str) -> dict:
    return {"feature": "all live reads and writes", "reason": reason}


def save(conn, report: dict) -> dict:
    """Redact, then record the report in capability_checks when a database connection is given."""
    text = redact(json.dumps(report, ensure_ascii=False))
    report = json.loads(text)
    if conn is not None:
        account = report.get("account") or {}
        conn.execute(
            "INSERT INTO capability_checks (platform, account_ref, adapter, status, checked_at, report) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (report["platform"], account.get("account_ref"), report["adapter"], report["status"],
             report["checked_at"], text),
        )
    log.info("%s check: %s", report["platform"], report["status"])
    return report


def latest(conn, platform: str):
    row = conn.execute("SELECT report FROM capability_checks WHERE platform=%s "
                       "ORDER BY checked_at DESC, check_id DESC LIMIT 1", (platform,)).fetchone()
    return json.loads(row["report"]) if row else None


def summary_tail(report: dict, fees_line: str) -> list:
    """The part of the human-readable summary every provider shares."""
    lines = []
    if report.get("supported_documented"):
        lines.append("Supported (documented, untested here): "
                     + ", ".join(f["format"] for f in report["supported_documented"]))
    lines.append("Simulated: " + "; ".join(report["simulated"]))
    lines.append("Manual: " + ", ".join(m["feature"] for m in report["manual"]))
    lines.append("Blocked: " + ", ".join(b["feature"] for b in report["blocked"]))
    lines.append("Fees: " + fees_line)
    for w in report.get("warnings", []):
        lines.append("Warning: " + w)
    if report.get("error"):
        lines.append("Error: " + report["error"])
    for i, step in enumerate(report.get("next_steps", []), 1):
        lines.append(f"Next {i}: {step}")
    return lines


def providers() -> dict:
    """platform -> provider module, in the order the CLI and reports list them."""
    from . import instagram, linkedin, youtube

    return {"linkedin": linkedin, "instagram": instagram, "youtube": youtube}


# the agents' view (Agent Hub) -----------------------------------------------------------------

STATUS_DIR = Path(__file__).resolve().parent.parent / "status"
STATUS_JSON, STATUS_MD = "platforms.json", "platforms.md"
AGENT_RULES = [
    "This file is the agents' view of the step 7 checks. It holds no tokens or secrets, and nothing was posted.",
    "Never open secrets/, postgres.env or any *.dpapi file, and never ask for a token, password or app secret.",
    "Do not run setup, connect or forget: they need Deepak's own sign-in. To get one done, or a fresh "
    "`checks --live`, create a hub task assigned to \"user\" that names the exact command.",
    "No live posting exists yet (step 8). A posting scope being granted does not mean posting is allowed: "
    "every live post needs Deepak's approval of the exact post, account, visibility and time "
    "(hub_update_task with action \"request_approval\").",
    "Plan content only with what is listed as supported or manual below; treat blocked items as unavailable.",
]


def _account_line(platform: str, account) -> str:
    if not account:
        return "none"
    if platform == "linkedin":
        return f"{account.get('name')} (member)"
    if platform == "youtube":
        return f"{account.get('title')} ({account.get('handle') or account.get('channel_id')})"
    return f"@{account.get('username')} ({account.get('account_type')})"


def agent_view(platform: str, report) -> dict:
    """The part of a report the agents need, in one predictable shape. Reports are already redacted."""
    module = providers()[platform]
    if report is None:
        return {"platform": platform, "status": "never_checked", "account": None, "posting_scope_granted": False,
                "next_steps": [f"Deepak runs `{module.CLI} check` (or `checks --live`)"]}
    granted = (report.get("scopes") or {}).get("granted", [])
    account = report.get("account")
    return {
        "platform": platform,
        "status": report["status"],
        "checked_at": report["checked_at"],
        "checked_at_local": report["checked_at_local"],
        # Only what planning needs; follower counts and other details stay in the database report.
        "account": {"account_ref": account.get("account_ref"), "kind": account.get("kind")} if account else None,
        "account_summary": _account_line(platform, account),
        "scopes_granted": granted,
        "posting_scope_granted": bool(report.get("supported_documented")),
        "posting_code": "not built yet (step 8); every live post needs Deepak's approval",
        "supported_documented": report.get("supported_documented", []),
        "manual": report.get("manual", []),
        "blocked": report.get("blocked", []),
        "limits": report.get("limits"),
        "limits_live": report.get("limits_live"),
        "warnings": report.get("warnings", []),
        "error": report.get("error"),
        "next_steps": report.get("next_steps", []),
    }


def write_status(conn, directory=None) -> tuple:
    """Write status/platforms.json and status/platforms.md from the latest stored reports."""
    directory = Path(directory or os.environ.get("CONTENT_STATUS_DIR") or STATUS_DIR)
    directory.mkdir(parents=True, exist_ok=True)
    now = utcnow()
    views = {p: agent_view(p, latest(conn, p)) for p in providers()}
    data = {"label": LABEL, "written_at": now, "written_local": timeutil.utc_to_local(now),
            "rules_for_agents": AGENT_RULES, "platforms": views}
    text = redact(json.dumps(data, indent=2, ensure_ascii=False))  # belt and braces: reports are redacted already

    titles = {p: m.TITLE for p, m in providers().items()}
    md = ["# Platform status: step 7 read-only checks", "",
          f"Written {data['written_local']} by `python -m content_system checks` (or a platform's `check`). "
          f"{LABEL.capitalize()}.", "",
          "| Platform | Status | Account | Checked | Posting scope |", "|---|---|---|---|---|"]
    for p, v in views.items():
        md.append(f"| {titles[p]} | {v['status']} | {v.get('account_summary', 'none')} | "
                  f"{v.get('checked_at_local', 'never')} | {'granted' if v['posting_scope_granted'] else 'no'} |")
    md += ["", "## Rules for agents", ""] + [f"- {r}" for r in AGENT_RULES]
    for p, v in views.items():
        md += ["", f"## {titles[p]}", "", f"- Status: {v['status']}"]
        if v.get("supported_documented"):
            md.append("- Supported (documented, untested here): "
                      + "; ".join(f"{f['format']} ({f['limits']})" for f in v["supported_documented"]))
        if v.get("limits_live"):
            q = v["limits_live"]
            md.append(f"- Publishing quota (live): {q.get('posts_used_last_24h')} of {q.get('posts_allowed')} used")
        for key, label in (("manual", "Manual"), ("blocked", "Blocked")):
            for item in v.get(key, []):
                md.append(f"- {label}: {item['feature']}: {item['reason']}")
        for w in v.get("warnings", []):
            md.append(f"- Warning: {w}")
        if v.get("error"):
            md.append(f"- Error: {v['error']}")
        for step in v.get("next_steps", []):
            md.append(f"- Next: {step}")

    json_path, md_path = directory / STATUS_JSON, directory / STATUS_MD
    for path, content in ((json_path, text), (md_path, redact("\n".join(md) + "\n"))):
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_text(content, encoding="utf-8")
        os.replace(tmp, path)
    return json_path, md_path
