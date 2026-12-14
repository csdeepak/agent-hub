r"""Step 7 for YouTube: the read-only capability check, against a fake Google on 127.0.0.1.

Run: .venv\Scripts\python -m unittest discover -s tests -v
"""

import base64
import contextlib
import hashlib
import io
import json
import secrets
import time
import unittest
import urllib.parse

from content_system import __main__ as cli
from content_system import db, livecheck, youtube

from provider_fakes import FakeProvider, ProviderCase

READ = youtube.SCOPE_BASE + "youtube.readonly"
UPLOAD = youtube.SCOPE_BASE + "youtube.upload"
CHANNEL = {"id": "UCtestchannel0000000001", "snippet": {
    "title": "Test Channel", "customUrl": "@testchannel", "country": "IN", "publishedAt": "2024-01-02T03:04:05Z"},
    "status": {"privacyStatus": "public", "isLinked": True, "longUploadsStatus": "eligible", "madeForKids": False,
               "selfDeclaredMadeForKids": False},
    "contentDetails": {"relatedPlaylists": {"uploads": "UUtestchannel0000000001"}}}


def setUpModule():
    try:
        db.connect("postgres").close()
    except Exception as e:
        raise RuntimeError("PostgreSQL is not reachable on 127.0.0.1:5433. Start it with "
                           "`.venv\\Scripts\\python -m content_system db-up`.") from e


class FakeGoogle(FakeProvider):
    """Google's authorization page (with PKCE), token endpoint and channels.list."""

    def __init__(self):
        super().__init__()
        self.client_id = "fake-client-" + secrets.token_hex(4) + ".apps.googleusercontent.com"
        self.client_secret = "GOCSPX-fake-" + secrets.token_hex(12)
        self.redirect_uri = None
        self.codes, self.access, self.refresh = {}, {}, {}
        self.deny = None
        self.channels = [CHANNEL]
        self.channel_error = None  # (status, body) to answer channels.list with
        self.endpoints = youtube.Endpoints(auth_base=self.base, token_base=self.base, api_base=self.base)

    def secrets(self):
        return [self.client_secret, *self.access, *self.refresh, *self.codes]

    def get(self, path, q, headers):
        if path == "/o/oauth2/v2/auth":
            if (q.get("client_id"), q.get("redirect_uri"), q.get("response_type")) != (
                    self.client_id, self.redirect_uri, "code") or q.get("code_challenge_method") != "S256":
                return 400, {"error": "invalid_request"}
            if self.deny:
                extra = {"error": self.deny}
            else:
                code = "4/0" + secrets.token_urlsafe(20)
                self.codes[code] = {"scopes": q["scope"].split(), "challenge": q["code_challenge"]}
                extra = {"code": code, "scope": q["scope"]}
            extra["state"] = q.get("state", "")
            return 302, None, {"Location": q["redirect_uri"] + "?" + urllib.parse.urlencode(extra)}
        if path == "/youtube/v3/channels":
            token = headers.get("Authorization", "").removeprefix("Bearer ")
            if self.channel_error:
                status, body = self.channel_error
                return status, json.loads(json.dumps(body).replace("TOKEN", token))
            entry = self.access.get(token)
            if not entry or entry["expires"] < time.time():
                return 401, {"error": {"code": 401, "message": f"Invalid Credentials {token}"}}
            if (q.get("part"), q.get("mine")) != (youtube.CHANNEL_PARTS, "true"):
                return 400, {"error": {"code": 400, "message": "bad parameters"}}
            return 200, {"kind": "youtube#channelListResponse", "items": self.channels}
        return super().get(path, q, headers)

    def _issue(self, scopes, with_refresh):
        access = "ya29.fake-" + secrets.token_urlsafe(30)
        self.access[access] = {"scopes": scopes, "expires": time.time() + 3599}
        body = {"access_token": access, "expires_in": 3599, "scope": " ".join(scopes), "token_type": "Bearer"}
        if with_refresh:
            refresh = "1//fake-" + secrets.token_urlsafe(30)
            self.refresh[refresh] = {"scopes": scopes, "revoked": False}
            body["refresh_token"] = refresh
        return body

    def post(self, path, form, q, headers):
        if path != "/token":
            return super().post(path, form, q, headers)
        if (form.get("client_id"), form.get("client_secret")) != (self.client_id, self.client_secret):
            return 401, {"error": "invalid_client"}
        if form.get("grant_type") == "authorization_code":
            entry = self.codes.pop(form.get("code"), None)
            verifier = form.get("code_verifier", "")
            challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
            if not entry or form.get("redirect_uri") != self.redirect_uri or challenge != entry["challenge"]:
                return 400, {"error": "invalid_grant"}
            return 200, self._issue(entry["scopes"], with_refresh=True)
        if form.get("grant_type") == "refresh_token":
            entry = self.refresh.get(form.get("refresh_token"))
            if not entry or entry["revoked"]:
                return 400, {"error": "invalid_grant", "error_description": "Token has been expired or revoked."}
            return 200, self._issue(entry["scopes"], with_refresh=False)
        return 400, {"error": "unsupported_grant_type"}

    def writes(self):
        reads = {("GET", "/o/oauth2/v2/auth"), ("POST", "/token"), ("GET", "/youtube/v3/channels")}
        return [r for r in self.requests if r not in reads]


class YouTubeCase(ProviderCase):
    fake_class = FakeGoogle

    def setUp(self):
        super().setUp()
        self.fake.redirect_uri = youtube.redirect_uri(self.port)

    def connect(self, **kw):
        youtube.save_app(self.store, self.fake.client_id, self.fake.client_secret)
        return youtube.connect(self.store, self.fake.endpoints, port=self.port, open_browser=self.browser(),
                               timeout_s=15, **kw)


class YouTubeCheckTests(YouTubeCase):
    def test_missing_credentials_keep_the_demo_working(self):
        self.database()
        report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "not_configured")
        self.assertIsNone(report["account"])
        self.assertTrue(any("Desktop app" in s for s in report["next_steps"]))
        self.assertEqual(self.fake.requests, [], "no Google call without credentials")

    def test_read_only_sign_in_and_check(self):
        """Default sign-in asks for youtube.readonly only, with PKCE; the check reads the channel (1 unit)."""
        self.database()
        with self.assertLogs("content_system", level="INFO") as logs:
            result = self.connect()
            report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
            livecheck.write_status(self.conn)
        self.assertEqual(result["granted_scopes"], ["youtube.readonly"])
        self.assertEqual(result["refresh_token"], "stored")
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["account"]["account_ref"], "youtube:UCtestchannel0000000001")
        self.assertEqual(report["account"]["handle"], "@testchannel")
        self.assertEqual(report["account"]["long_uploads"], "eligible")
        self.assertEqual(report["scopes"]["granted"], ["youtube.readonly"])
        self.assertFalse(report["token"]["renewed_now"])
        self.assertEqual(report["supported_documented"], [])
        self.assertTrue(report["blocked"][0]["feature"].startswith("posting ("))
        self.assertIsNone(report["fees"]["amount"])
        self.assertEqual(self.fake.requests, [
            ("GET", "/o/oauth2/v2/auth"), ("POST", "/token"), ("GET", "/youtube/v3/channels")])
        self.assertEqual(self.fake.writes(), [])

        row = self.conn.execute("SELECT * FROM capability_checks").fetchone()
        self.assertEqual((row["platform"], row["status"]), ("youtube", "ok"))
        raw = self.store.path("youtube").read_bytes()
        for value in self.fake.secrets():
            self.assertNotIn(value.encode(), raw)
        self.assert_no_secrets(json.dumps(result), json.dumps(report), row["report"], "\n".join(logs.output),
                               self.status_files())
        view = json.loads((self.tmp / "status" / "platforms.json").read_text(encoding="utf-8"))
        self.assertEqual(view["platforms"]["youtube"]["status"], "ok")
        self.assertFalse(view["platforms"]["youtube"]["posting_scope_granted"])
        self.assertEqual(view["platforms"]["linkedin"]["status"], "never_checked")

    def test_expired_access_token_is_renewed_with_the_refresh_token(self):
        self.database()
        self.connect()
        old = self.store.load("youtube")["access_token"]
        self.store.update("youtube", access_token_expires_at="2026-01-01T00:00:00Z")
        report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "ok")
        self.assertTrue(report["token"]["renewed_now"])
        self.assertEqual(self.fake.requests[-2:], [("POST", "/token"), ("GET", "/youtube/v3/channels")])
        stored = self.store.load("youtube")
        self.assertNotEqual(stored["access_token"], old)
        self.assertIn(stored["refresh_token"], self.fake.refresh)
        self.assert_no_secrets(json.dumps(report))

    def test_revoked_refresh_token_pauses_and_keeps_secrets_out(self):
        self.database()
        self.connect()
        for entry in self.fake.refresh.values():
            entry["revoked"] = True
        self.store.update("youtube", access_token_expires_at="2026-01-01T00:00:00Z")
        with self.assertLogs("content_system", level="INFO") as logs:
            report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "needs_sign_in")
        self.assertEqual(report["token"]["status"], "expired or revoked")
        self.assertIn("all live reads and writes", report["blocked"][0]["feature"])
        self.assertNotIn(("GET", "/youtube/v3/channels"), self.fake.requests)
        row = self.conn.execute("SELECT report FROM capability_checks").fetchone()
        self.assert_no_secrets(json.dumps(report), row["report"], "\n".join(logs.output))

    def test_posting_scope_lists_documented_formats_without_uploading(self):
        self.database()
        self.connect(with_posting_scope=True)
        report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertIn("youtube.upload", report["scopes"]["granted"])
        self.assertEqual([f["format"] for f in report["supported_documented"]],
                         [f["format"] for f in youtube.POSTING_FORMATS])
        self.assertFalse(any(b["feature"].startswith("posting (") for b in report["blocked"]))
        self.assertEqual(self.fake.writes(), [], "the check must not upload even with the upload scope")

    def test_account_without_a_channel_is_an_error_not_a_crash(self):
        self.database()
        self.connect()
        self.fake.channels = []
        report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "error")
        self.assertIn("no YouTube channel", report["error"])

    def test_api_error_that_echoes_the_token_is_redacted(self):
        self.database()
        self.connect()
        self.fake.channel_error = (403, {"error": {"code": 403, "message": "YouTube Data API v3 has not been "
                                                   "used in project 1 (token TOKEN)",
                                                   "errors": [{"reason": "accessNotConfigured"}]}})
        report = youtube.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "error")
        self.assertIn("HTTP 403", report["error"])
        self.assertIn("[REDACTED]", report["error"])
        self.assertTrue(report["next_steps"])
        self.assert_no_secrets(json.dumps(report))

    def test_cancelled_sign_in_stores_nothing(self):
        self.fake.deny = "access_denied"
        with self.assertRaisesRegex(youtube.YouTubeError, "access_denied"):
            self.connect()
        self.assertNotIn("access_token", self.store.load("youtube"))
        self.assertNotIn(("POST", "/token"), self.fake.requests)

    def test_client_refuses_anything_but_the_reads(self):
        client = youtube.YouTubeClient(self.fake.endpoints)
        base = self.fake.base
        for method, url in [
            ("POST", base + "/youtube/v3/videos?part=snippet,status"),
            ("POST", base + "/upload/youtube/v3/videos?uploadType=resumable&part=snippet"),
            ("PUT", base + "/youtube/v3/videos?part=status"),
            ("POST", base + "/youtube/v3/thumbnails/set?videoId=x"),
            ("DELETE", base + "/youtube/v3/videos?id=x"),
            ("POST", base + "/revoke?token=x"),
            ("GET", base + "/youtube/v3/channels?part=snippet,status,contentDetails&mine=true&onBehalfOfContentOwner=x"),
            ("GET", base + "/youtube/v3/channels?part=id&mine=true"),
            ("GET", base + "/youtube/v3/channels?part=snippet,status,contentDetails&mine=true&mine=false"),
            ("GET", base + "/youtube/v3/channels?part=id&part=snippet,status,contentDetails&mine=true"),
            ("POST", base + "/youtube/v3/channels?part=snippet,status,contentDetails&mine=true"),
            ("GET", base + "/youtube/v3/videos?part=snippet&myRating=like"),
        ]:
            with self.assertRaises(youtube.livecheck.WriteBlocked, msg=f"{method} {url}"):
                client.request(method, url)
        with self.assertRaises(livecheck.WriteBlocked):
            youtube.YouTubeClient().request("GET", "http://www.googleapis.com/youtube/v3/channels"
                                                   "?part=snippet,status,contentDetails&mine=true")
        self.assertEqual(self.fake.requests, [])

    def test_cli_checks_without_credentials(self):
        database = self.database()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = cli.main(["--database", database, "checks", "--live"])
        self.assertEqual(code, 0)
        text = out.getvalue()
        for title in ("LinkedIn", "Instagram", "YouTube"):
            self.assertIn(f"{title} check: not_configured", text)
        self.assertIn("Agent view written to", text)
        self.assertEqual(self.fake.requests, [])
        view = json.loads((self.tmp / "status" / "platforms.json").read_text(encoding="utf-8"))
        self.assertEqual({p: v["status"] for p, v in view["platforms"].items()},
                         {"linkedin": "not_configured", "instagram": "not_configured", "youtube": "not_configured"})
        self.assertTrue(view["rules_for_agents"])


if __name__ == "__main__":
    unittest.main()
