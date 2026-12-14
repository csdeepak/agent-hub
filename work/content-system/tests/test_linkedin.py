r"""Step 7 for LinkedIn: the read-only capability check, against a fake LinkedIn on 127.0.0.1.

No real LinkedIn host is contacted: outbound network is blocked except loopback (the fake LinkedIn,
the sign-in callback and PostgreSQL), and every test asserts that no blocked attempt happened.
Run: .venv\Scripts\python -m unittest discover -s tests -v
"""

import contextlib
import io
import json
import os
import secrets
import socket
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from content_system import __main__ as cli
from content_system import db, demo, linkedin, netguard
from content_system.secretstore import SecretStore, SecretStoreError

WRITE_PATHS = ("/rest/posts", "/v2/ugcPosts", "/rest/images", "/rest/videos", "/rest/documents", "/v2/assets")


def setUpModule():
    try:
        db.connect("postgres").close()
    except Exception as e:
        raise RuntimeError("PostgreSQL is not reachable on 127.0.0.1:5433. Start it with "
                           "`.venv\\Scripts\\python -m content_system db-up`.") from e


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class FakeLinkedIn:
    """Just enough of LinkedIn's OAuth, introspection and userinfo endpoints. Records every request."""

    def __init__(self):
        self.client_id = "fake-client-id-" + secrets.token_hex(4)
        self.client_secret = "fake-client-secret-" + secrets.token_hex(12)
        self.member = {"sub": "Ab12Cd34", "name": "Test Member", "given_name": "Test",
                       "family_name": "Member", "locale": {"country": "IN", "language": "en"}}
        self.requests = []
        self.codes = {}
        self.tokens = {}
        self.redirect_uri = None
        self.deny = None              # e.g. "user_cancelled_authorize"
        self.userinfo_fails = False   # answer 401 (and echo the token, as some APIs do)
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def _send(self, code, body=None, headers=None):
                data = json.dumps(body or {}).encode("utf-8")
                self.send_response(code)
                for k, v in (headers or {}).items():
                    self.send_header(k, v)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _form(self):
                length = int(self.headers.get("Content-Length") or 0)
                return dict(urllib.parse.parse_qsl(self.rfile.read(length).decode("ascii")))

            def do_GET(self):  # noqa: N802
                parsed = urllib.parse.urlsplit(self.path)
                fake.requests.append(("GET", parsed.path))
                q = dict(urllib.parse.parse_qsl(parsed.query))
                if parsed.path == "/oauth/v2/authorization":
                    if q.get("client_id") != fake.client_id or q.get("redirect_uri") != fake.redirect_uri:
                        return self._send(400, {"error": "invalid_request"})
                    if fake.deny:
                        extra = {"error": fake.deny, "error_description": "member said no"}
                    else:
                        code = secrets.token_urlsafe(16)
                        fake.codes[code] = q["scope"].split()
                        extra = {"code": code}
                    extra["state"] = q.get("state", "")
                    return self._send(302, headers={
                        "Location": q["redirect_uri"] + "?" + urllib.parse.urlencode(extra)})
                if parsed.path == "/v2/userinfo":
                    token = self.headers.get("Authorization", "").removeprefix("Bearer ")
                    entry = fake.tokens.get(token)
                    if fake.userinfo_fails or not entry or entry["status"] != "active":
                        return self._send(401, {"message": f"Invalid access token {token}"})
                    return self._send(200, fake.member)
                return self._send(405, {"message": "not in the fake"})

            def do_POST(self):  # noqa: N802
                path = urllib.parse.urlsplit(self.path).path
                fake.requests.append(("POST", path))
                form = self._form()
                if (form.get("client_id"), form.get("client_secret")) != (fake.client_id, fake.client_secret):
                    return self._send(401, {"error": "invalid_client"})
                if path == "/oauth/v2/accessToken":
                    scopes = fake.codes.pop(form.get("code"), None)
                    if scopes is None or form.get("redirect_uri") != fake.redirect_uri:
                        return self._send(400, {"error": "invalid_grant"})
                    token = "AQX" + secrets.token_urlsafe(40)
                    now = int(time.time())
                    fake.tokens[token] = {"scopes": scopes, "status": "active", "created": now,
                                          "expires": now + 5184000}
                    return self._send(200, {"access_token": token, "expires_in": 5184000,
                                            "scope": ",".join(scopes), "id_token": "eyJ.fake.idtoken"})
                if path == "/oauth/v2/introspectToken":
                    entry = fake.tokens.get(form.get("token"))
                    if not entry:
                        return self._send(400, {"error": "invalid token"})
                    return self._send(200, {
                        "active": entry["status"] == "active", "status": entry["status"],
                        "scope": ",".join(entry["scopes"]), "client_id": fake.client_id,
                        "created_at": entry["created"], "authorized_at": entry["created"],
                        "expires_at": entry["expires"], "auth_type": "3L"})
                return self._send(405, {"message": "not in the fake"})

            do_PUT = do_DELETE = do_POST

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.endpoints = linkedin.Endpoints(oauth_base=self.base, api_base=self.base)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def stop(self):
        self.server.shutdown()
        self.server.server_close()

    def writes(self):
        return [r for r in self.requests if r[1] in WRITE_PATHS or r[1].startswith("/rest/")]

    def only_token(self):
        assert len(self.tokens) == 1, self.tokens
        return next(iter(self.tokens))


class LinkedInCase(unittest.TestCase):
    def setUp(self):
        netguard.install(allow_loopback=True)
        netguard.reset_attempts()
        self._tmp = tempfile.TemporaryDirectory(prefix="content-li-", ignore_cleanup_errors=True)
        self.store = SecretStore(Path(self._tmp.name) / "secrets")
        self.fake = FakeLinkedIn()
        self.port = free_port()
        self.fake.redirect_uri = linkedin.redirect_uri(self.port)
        self.conn = None

    def tearDown(self):
        if self.conn is not None:
            self.conn.close()
        self.fake.stop()
        netguard.uninstall()
        self._tmp.cleanup()
        self.assertEqual(netguard.attempts(), [], "a blocked network attempt happened")

    def database(self):
        name = "cs_test_" + uuid.uuid4().hex[:12]
        db.create_database(name)
        self.addCleanup(db.drop_database, name)
        self.conn = db.connect(name)
        db.migrate(self.conn)
        return name

    def browser(self, before=None):
        """Stands in for the member's browser: follows LinkedIn's redirect back to the callback."""
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        def visit(url):
            def run():
                if before:
                    before(opener)
                with opener.open(url, timeout=10) as resp:
                    resp.read()
            threading.Thread(target=run, daemon=True).start()
        return visit

    def connect(self, **kw):
        linkedin.save_app(self.store, self.fake.client_id, self.fake.client_secret)
        return linkedin.connect(self.store, self.fake.endpoints, port=self.port,
                                open_browser=kw.pop("open_browser", self.browser()), timeout_s=15, **kw)

    def assert_no_secrets(self, *texts):
        hidden = [self.fake.client_secret, *self.fake.tokens]
        for text in texts:
            for value in hidden:
                self.assertNotIn(value, text)


class LinkedInCheckTests(LinkedInCase):
    def test_missing_credentials_keep_the_demo_working(self):
        """Handoff step 7: missing credentials leave the local demo operational."""
        database = self.database()
        report = linkedin.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "not_configured")
        self.assertIsNone(report["account"])
        self.assertTrue(any("redirect URL" in s for s in report["next_steps"]))
        self.assertEqual(self.fake.requests, [], "no LinkedIn call without credentials")

        data = Path(self._tmp.name) / "demo"
        conn = demo.setup(data, database=database)
        try:
            summary = demo.run_step6(conn, data)
            self.assertEqual(summary["receipts"], 1)
            caps = demo.capability_report(conn, data)
            self.assertEqual(len(caps["accounts"]), 3)
            self.assertEqual(caps["live_checks"]["linkedin"]["status"], "not_configured")
        finally:
            conn.close()

    def test_identity_only_sign_in_and_check(self):
        """Default sign-in asks for openid + profile only; the check records account, scopes, version, fees."""
        self.database()
        with self.assertLogs("content_system", level="INFO") as logs:
            result = self.connect()
            report = linkedin.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(result["granted_scopes"], ["openid", "profile"])
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["account"]["name"], "Test Member")
        self.assertEqual(report["account"]["person_urn"], "urn:li:person:Ab12Cd34")
        self.assertEqual(report["scopes"]["granted"], ["openid", "profile"])
        self.assertEqual(report["token"]["status"], "active")
        self.assertGreater(report["token"]["days_left"], 59)
        self.assertEqual(report["version"]["posts_api"], linkedin.POSTS_API_VERSION)
        self.assertIsNone(report["fees"]["amount"])
        self.assertEqual(report["supported_documented"], [])
        self.assertTrue(report["blocked"][0]["feature"].startswith("posting ("))
        self.assertTrue(report["simulated"] and report["manual"])

        self.assertEqual(self.fake.requests, [
            ("GET", "/oauth/v2/authorization"), ("POST", "/oauth/v2/accessToken"),
            ("POST", "/oauth/v2/introspectToken"), ("GET", "/v2/userinfo")])
        self.assertEqual(self.fake.writes(), [])

        row = self.conn.execute("SELECT * FROM capability_checks").fetchone()
        self.assertEqual((row["platform"], row["status"], row["account_ref"]), ("linkedin", "ok", "linkedin:Ab12Cd34"))
        raw = self.store.path("linkedin").read_bytes()
        self.assertNotIn(self.fake.client_secret.encode(), raw)
        self.assertNotIn(self.fake.only_token().encode(), raw)
        self.assertNotIn(b"eyJ.fake.idtoken", raw)
        self.assertNotIn("id_token", self.store.load("linkedin"))
        self.assert_no_secrets(json.dumps(result), json.dumps(report), row["report"], "\n".join(logs.output))

    def test_posting_scope_lists_documented_formats_without_posting(self):
        self.database()
        self.connect(with_posting_scope=True)
        report = linkedin.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertIn("w_member_social", report["scopes"]["granted"])
        formats = [f["format"] for f in report["supported_documented"]]
        self.assertEqual(formats, [f["format"] for f in linkedin.POSTING_FORMATS])
        self.assertTrue(all("untested" in f["status"] for f in report["supported_documented"]))
        self.assertFalse(any(b["feature"].startswith("posting (") for b in report["blocked"]))
        self.assertEqual(self.fake.writes(), [], "the check must not post even with the posting scope")

    def test_client_refuses_anything_but_the_three_reads(self):
        client = linkedin.LinkedInClient(self.fake.endpoints)
        for method, path in [("POST", "/rest/posts"), ("POST", "/v2/ugcPosts"), ("GET", "/rest/posts"),
                             ("DELETE", "/v2/userinfo"), ("POST", "/v2/userinfo"),
                             ("POST", "/rest/videos?action=initializeUpload")]:
            with self.assertRaises(linkedin.WriteBlocked, msg=f"{method} {path}"):
                client.request(method, self.fake.base + path)
        with self.assertRaises(linkedin.WriteBlocked):
            linkedin.LinkedInClient().request("GET", "http://api.linkedin.com/v2/userinfo")
        with self.assertRaises(linkedin.WriteBlocked):
            linkedin.LinkedInClient().request("GET", "https://evil.example/v2/userinfo")
        self.assertEqual(self.fake.requests, [])

    def test_revoked_token_pauses_and_keeps_secrets_out(self):
        """Handoff 'expired permission': writes pause, drafts stay, no secret in logs or the report."""
        self.database()
        self.connect()
        token = self.fake.only_token()
        self.fake.tokens[token]["status"] = "revoked"
        with self.assertLogs("content_system", level="INFO") as logs:
            report = linkedin.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "needs_sign_in")
        self.assertEqual(report["token"]["status"], "revoked")
        self.assertIn("all live reads and writes", report["blocked"][0]["feature"])
        self.assertNotIn(("GET", "/v2/userinfo"), self.fake.requests)
        row = self.conn.execute("SELECT report FROM capability_checks").fetchone()
        self.assert_no_secrets(json.dumps(report), row["report"], "\n".join(logs.output))

    def test_provider_error_that_echoes_the_token_is_redacted(self):
        self.database()
        self.connect()
        self.fake.userinfo_fails = True
        report = linkedin.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "error")
        self.assertIn("HTTP 401", report["error"])
        self.assertIn("[REDACTED]", report["error"])
        row = self.conn.execute("SELECT report FROM capability_checks").fetchone()
        self.assert_no_secrets(json.dumps(report), row["report"])

    def test_cancelled_sign_in_stores_nothing(self):
        self.fake.deny = "user_cancelled_authorize"
        with self.assertRaisesRegex(linkedin.LinkedInError, "user_cancelled_authorize"):
            self.connect()
        self.assertNotIn("access_token", self.store.load("linkedin"))
        self.assertNotIn(("POST", "/oauth/v2/accessToken"), self.fake.requests)

    def test_callback_ignores_answers_with_the_wrong_state(self):
        """Another page hitting the callback port cannot plant its own code."""
        statuses = []

        def forged(opener):
            url = f"http://localhost:{self.port}{linkedin.CALLBACK_PATH}?code=planted&state=wrong"
            for _ in range(50):
                try:
                    opener.open(url, timeout=5)
                except urllib.error.HTTPError as e:
                    statuses.append(e.code)
                    return
                except urllib.error.URLError:
                    time.sleep(0.05)  # callback server not up yet

        result = self.connect(open_browser=self.browser(before=forged))
        self.assertEqual(statuses, [400])
        self.assertTrue(result["connected"])
        self.assertEqual(self.fake.requests.count(("POST", "/oauth/v2/accessToken")), 1)

    def test_cli_check_without_credentials(self):
        database = self.database()
        out = io.StringIO()
        with mock.patch.dict(os.environ, {"CONTENT_SECRETS_DIR": str(self.store.dir),
                                          "CONTENT_STATUS_DIR": str(Path(self._tmp.name) / "status")}), \
                contextlib.redirect_stdout(out):
            code = cli.main(["--database", database, "linkedin", "check"])
        self.assertEqual(code, 0)
        self.assertIn("LinkedIn check: not_configured", out.getvalue())
        self.assertIn("Next 1:", out.getvalue())


class SecretStoreTests(unittest.TestCase):
    def test_encrypted_round_trip_and_corruption(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
            store = SecretStore(d)
            store.save("linkedin", {"client_id": "id-1", "client_secret": "s3cret-value-123"})
            self.assertNotIn(b"s3cret-value-123", store.path("linkedin").read_bytes())
            self.assertEqual(store.load("linkedin")["client_secret"], "s3cret-value-123")
            store.path("linkedin").write_bytes(b"not dpapi")
            with self.assertRaises(SecretStoreError):
                store.load("linkedin")
            with self.assertRaises(ValueError):
                store.path("../escape")


class NetguardAllowListTests(unittest.TestCase):
    def test_allowed_name_allows_its_addresses_on_that_port_only(self):
        port = free_port()
        netguard.install(allow_loopback=False, allow=[("localhost", port)])
        netguard.reset_attempts()
        try:
            infos = socket.getaddrinfo("localhost", port, type=socket.SOCK_STREAM)
            family, _, _, _, addr = next(i for i in infos if i[0] == socket.AF_INET)
            with socket.socket(family) as s:
                s.connect_ex(addr)  # allowed through the guard (the OS may refuse it; that is fine)
            with socket.socket(family) as s, self.assertRaises(netguard.NetworkBlocked):
                s.connect((addr[0], port + 1))
            with self.assertRaises(netguard.NetworkBlocked):
                socket.getaddrinfo("example.com", 443)
        finally:
            netguard.uninstall()
            netguard.reset_attempts()


if __name__ == "__main__":
    unittest.main()
