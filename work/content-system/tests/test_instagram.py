r"""Step 7 for Instagram: the read-only capability check, against a fake Instagram on 127.0.0.1.

Run: .venv\Scripts\python -m unittest discover -s tests -v
"""

import json
import secrets
import unittest
import urllib.parse

from content_system import db, demo, instagram, livecheck

from provider_fakes import FakeProvider, ProviderCase

V = instagram.GRAPH_VERSION
IG_ID = "17841400000000001"


def setUpModule():
    try:
        db.connect("postgres").close()
    except Exception as e:
        raise RuntimeError("PostgreSQL is not reachable on 127.0.0.1:5433. Start it with "
                           "`.venv\\Scripts\\python -m content_system db-up`.") from e


def oauth_error(message):
    return 400, {"error": {"message": message, "type": "OAuthException", "code": 190, "fbtrace_id": "x"}}


class FakeInstagram(FakeProvider):
    """Instagram Login: authorize, code exchange, 60-day token swap and renewal, /me, publishing limit."""

    def __init__(self):
        super().__init__()
        self.client_id = "9" + secrets.token_hex(7)
        self.client_secret = "fake-ig-secret-" + secrets.token_hex(12)
        self.redirect_uri = None
        self.codes, self.short, self.long = {}, {}, {}
        self.deny = None
        self.account_type = "Media_Creator"
        self.endpoints = instagram.Endpoints(auth_base=self.base, token_base=self.base, graph_base=self.base)

    def secrets(self):
        return [self.client_secret, *self.short, *self.long, *self.codes]

    def _long_token(self, scopes):
        token = "IGAA" + secrets.token_urlsafe(40)
        self.long[token] = {"scopes": scopes, "valid": True}
        return token

    def get(self, path, q, headers):
        if path == "/oauth/authorize":
            if (q.get("client_id"), q.get("redirect_uri"), q.get("response_type")) != (
                    self.client_id, self.redirect_uri, "code"):
                return 400, {"error_message": "Invalid redirect_uri"}
            if self.deny:
                extra = {"error": "access_denied", "error_reason": self.deny,
                         "error_description": "The user denied your request."}
            else:
                code = "AQ" + secrets.token_urlsafe(24)
                self.codes[code] = q["scope"].split(",")
                extra = {"code": code}
            extra["state"] = q.get("state", "")
            # Meta appends '#_' to the redirect; browsers do not send the fragment to the server.
            return 302, None, {"Location": q["redirect_uri"] + "?" + urllib.parse.urlencode(extra) + "#_"}
        if path == "/access_token":
            if q.get("grant_type") != "ig_exchange_token" or q.get("client_secret") != self.client_secret:
                return 400, {"error": {"message": "bad exchange", "type": "OAuthException", "code": 101}}
            scopes = self.short.pop(q.get("access_token"), None)
            if scopes is None:
                return oauth_error("Invalid OAuth access token")
            return 200, {"access_token": self._long_token(scopes), "token_type": "bearer", "expires_in": 5184000}
        if path == "/refresh_access_token":
            entry = self.long.get(q.get("access_token"))
            if q.get("grant_type") != "ig_refresh_token" or not entry or not entry["valid"]:
                return oauth_error(f"Invalid OAuth access token - Cannot parse access token {q.get('access_token')}")
            entry["valid"] = False  # the old token is replaced
            return 200, {"access_token": self._long_token(entry["scopes"]), "token_type": "bearer",
                         "expires_in": 5184000}
        entry = self.long.get(q.get("access_token"))
        if path == f"/{V}/me":
            if not entry or not entry["valid"]:
                return oauth_error(f"Error validating access token: {q.get('access_token')}")
            if q.get("fields") != instagram.ME_FIELDS:
                return 400, {"error": {"message": "Tried accessing nonexisting field", "code": 100}}
            return 200, {"id": "2600000000000001", "user_id": IG_ID, "username": "test.creator",
                         "name": "Test Creator", "account_type": self.account_type, "followers_count": 1234,
                         "follows_count": 56, "media_count": 78}
        if path == f"/{V}/{IG_ID}/content_publishing_limit":
            if not entry or not entry["valid"] or "instagram_business_content_publish" not in entry["scopes"]:
                return 400, {"error": {"message": "permission missing", "type": "OAuthException", "code": 10}}
            return 200, {"data": [{"quota_usage": 2, "config": {"quota_total": 50, "quota_duration": 86400}}]}
        return super().get(path, q, headers)

    def post(self, path, form, q, headers):
        if path != "/oauth/access_token":
            return super().post(path, form, q, headers)
        if (form.get("client_id"), form.get("client_secret")) != (self.client_id, self.client_secret):
            return 400, {"error_type": "OAuthException", "code": 400, "error_message": "Invalid Client ID"}
        scopes = self.codes.pop(form.get("code"), None)
        if scopes is None or form.get("redirect_uri") != self.redirect_uri or form.get("grant_type") != \
                "authorization_code":
            return 400, {"error_type": "OAuthException", "code": 400,
                         "error_message": "Matching code was not found or was already used"}
        short = "IGQ" + secrets.token_urlsafe(30)
        self.short[short] = scopes
        return 200, {"data": [{"access_token": short, "user_id": "2600000000000001", "permissions": ",".join(scopes)}]}

    def writes(self):
        reads = {("GET", "/oauth/authorize"), ("POST", "/oauth/access_token"), ("GET", "/access_token"),
                 ("GET", "/refresh_access_token"), ("GET", f"/{V}/me"),
                 ("GET", f"/{V}/{IG_ID}/content_publishing_limit")}
        return [r for r in self.requests if r not in reads]


class InstagramCase(ProviderCase):
    fake_class = FakeInstagram

    def setUp(self):
        super().setUp()
        self.fake.redirect_uri = instagram.redirect_uri(self.port)

    def connect(self, **kw):
        instagram.save_app(self.store, self.fake.client_id, self.fake.client_secret)
        kw.setdefault("open_browser", self.browser())
        return instagram.connect(self.store, self.fake.endpoints, port=self.port, timeout_s=15, **kw)


class InstagramCheckTests(InstagramCase):
    def test_missing_credentials_keep_the_demo_working(self):
        database = self.database()
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "not_configured")
        self.assertTrue(any("professional account" in s for s in report["next_steps"]))
        self.assertEqual(self.fake.requests, [])

        data = self.tmp / "demo"
        conn = demo.setup(data, database=database)
        try:
            self.assertEqual(demo.run_step6(conn, data)["receipts"], 1)
            caps = demo.capability_report(conn, data)
            self.assertEqual(caps["live_checks"]["instagram"]["status"], "not_configured")
            self.assertIsNone(caps["live_checks"]["youtube"])
            ig = next(a for a in caps["accounts"] if a["adapter"] == "fake-instagram")
            self.assertTrue(any("live_checks.instagram" in b for b in ig["blocked"]))
        finally:
            conn.close()

    def test_identity_only_sign_in_and_check(self):
        """Default sign-in asks for instagram_business_basic only; the one-hour token is swapped at once."""
        self.database()
        with self.assertLogs("content_system", level="INFO") as logs:
            result = self.connect()
            report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
            livecheck.write_status(self.conn)
        self.assertEqual(result["granted_scopes"], ["instagram_business_basic"])
        self.assertGreater(livecheck.days_left(result["token_expires_at"], livecheck.utcnow()), 59)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["account"]["account_ref"], f"instagram:{IG_ID}")
        self.assertEqual(report["account"]["kind"], "creator")
        self.assertEqual(report["account"]["username"], "test.creator")
        self.assertFalse(report["token"]["renewed_now"])
        self.assertEqual(report["supported_documented"], [])
        self.assertNotIn("limits_live", report)
        self.assertTrue(report["blocked"][0]["feature"].startswith("posting ("))
        self.assertEqual(self.fake.requests, [
            ("GET", "/oauth/authorize"), ("POST", "/oauth/access_token"), ("GET", "/access_token"),
            ("GET", f"/{V}/me")])
        self.assertEqual(self.fake.writes(), [])

        stored = self.store.load("instagram")
        self.assertIn(stored["access_token"], self.fake.long, "the 60-day token is stored, not the one-hour one")
        row = self.conn.execute("SELECT * FROM capability_checks").fetchone()
        self.assertEqual((row["platform"], row["account_ref"]), ("instagram", f"instagram:{IG_ID}"))
        raw = self.store.path("instagram").read_bytes()
        for value in self.fake.secrets():
            self.assertNotIn(value.encode(), raw)
        self.assert_no_secrets(json.dumps(result), json.dumps(report), row["report"], "\n".join(logs.output),
                               self.status_files())
        self.assertIn("@test.creator", self.status_files())

    def test_posting_scope_reads_the_live_quota_without_publishing(self):
        self.database()
        self.connect(with_posting_scope=True)
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertIn("instagram_business_content_publish", report["scopes"]["granted"])
        self.assertEqual(report["limits_live"]["posts_allowed"], 50)
        self.assertEqual(report["limits_live"]["posts_used_last_24h"], 2)
        self.assertEqual([f["format"] for f in report["supported_documented"]],
                         [f["format"] for f in instagram.POSTING_FORMATS])
        self.assertEqual(self.fake.writes(), [], "the check must not publish even with the posting scope")

    def test_token_is_renewed_once_a_day_old(self):
        self.database()
        self.connect()
        old = self.store.load("instagram")["access_token"]
        self.store.update("instagram", token_issued_at="2026-12-01T00:00:00Z")
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "ok")
        self.assertTrue(report["token"]["renewed_now"])
        new = self.store.load("instagram")["access_token"]
        self.assertNotEqual(new, old)
        self.assertTrue(self.fake.long[new]["valid"])
        self.assertIn(("GET", "/refresh_access_token"), self.fake.requests)
        self.assert_no_secrets(json.dumps(report))

    def test_revoked_token_pauses_and_keeps_secrets_out(self):
        self.database()
        self.connect()
        for entry in self.fake.long.values():
            entry["valid"] = False
        with self.assertLogs("content_system", level="INFO") as logs:
            report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "needs_sign_in")
        self.assertIn("all live reads and writes", report["blocked"][0]["feature"])
        row = self.conn.execute("SELECT report FROM capability_checks").fetchone()
        self.assert_no_secrets(json.dumps(report), row["report"], "\n".join(logs.output))

    def test_renewal_error_that_echoes_the_token_is_redacted(self):
        self.database()
        self.connect()
        for entry in self.fake.long.values():
            entry["valid"] = False
        self.store.update("instagram", token_issued_at="2026-12-01T00:00:00Z")
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "needs_sign_in")
        self.assertNotIn(("GET", f"/{V}/me"), self.fake.requests)
        self.assert_no_secrets(json.dumps(report))

    def test_expired_token_needs_sign_in_without_any_call(self):
        self.database()
        self.connect()
        calls = len(self.fake.requests)
        self.store.update("instagram", token_expires_at="2026-01-01T00:00:00Z")
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertEqual(report["status"], "needs_sign_in")
        self.assertEqual(len(self.fake.requests), calls)

    def test_personal_account_is_flagged(self):
        self.database()
        self.connect()
        self.fake.account_type = "Personal"
        report = instagram.check(self.store, self.fake.endpoints, conn=self.conn)
        self.assertTrue(any("not Business or Creator" in w for w in report["warnings"]))

    def test_https_redirect_uses_the_pasted_address(self):
        """If Meta insists on https, Deepak pastes the address the browser landed on (code ends in '#_')."""
        https_uri = f"https://localhost:{self.port}{instagram.CALLBACK_PATH}"
        self.fake.redirect_uri = https_uri
        opened = []
        result = self.connect(redirect=https_uri, open_browser=opened.append,
                              paste=lambda provider, redirect: self.redirect_location(opened[0]))
        self.assertTrue(result["connected"])
        self.assertEqual(self.fake.requests.count(("POST", "/oauth/access_token")), 1)

    def test_pasted_address_from_elsewhere_or_with_the_wrong_state_is_refused(self):
        https_uri = f"https://localhost:{self.port}{instagram.CALLBACK_PATH}"
        self.fake.redirect_uri = https_uri
        for pasted in (  # the real answer (right state, real code), but under another host; then a wrong state
                lambda url: self.redirect_location(url).replace(f"https://localhost:{self.port}", "https://evil.example"),
                lambda url: self.redirect_location(url).replace("state=", "state=x")):
            opened = []
            with self.assertRaises(instagram.InstagramError):
                self.connect(redirect=https_uri, open_browser=opened.append,
                             paste=lambda provider, redirect, f=pasted: f(opened[0]))
        self.assertNotIn("access_token", self.store.load("instagram"))
        self.assertNotIn(("POST", "/oauth/access_token"), self.fake.requests)

    def test_cancelled_sign_in_stores_nothing(self):
        self.fake.deny = "user_denied"
        with self.assertRaisesRegex(instagram.InstagramError, "user_denied|access_denied"):
            self.connect()
        self.assertNotIn("access_token", self.store.load("instagram"))

    def test_client_refuses_anything_but_the_reads(self):
        client = instagram.InstagramClient(self.fake.endpoints)
        base = self.fake.base
        for method, url in [
            ("POST", f"{base}/{V}/{IG_ID}/media?media_type=REELS&video_url=x"),
            ("POST", f"{base}/{V}/{IG_ID}/media_publish?creation_id=1"),
            ("GET", f"{base}/{V}/{IG_ID}/media"),
            ("DELETE", f"{base}/{V}/1234"),
            ("GET", f"{base}/{V}/me?fields={instagram.ME_FIELDS}&access_token=t&method=post"),
            ("GET", f"{base}/{V}/me?fields=id,username&access_token=t"),
            ("GET", f"{base}/v26.0/me?fields={instagram.ME_FIELDS}&access_token=t"),
            ("GET", f"{base}/access_token?grant_type=fb_exchange_token&client_secret=s&access_token=t"),
            ("POST", f"{base}/{V}/{IG_ID}/content_publishing_limit?fields=quota_usage,config&access_token=t"),
            ("GET", f"{base}/{V}/me/content_publishing_limit?fields=quota_usage,config&access_token=t"),
            ("GET", f"{base}/{V}/{IG_ID}/comments?access_token=t"),
        ]:
            with self.assertRaises(livecheck.WriteBlocked, msg=f"{method} {url}"):
                client.request(method, url)
        with self.assertRaises(livecheck.WriteBlocked):
            instagram.InstagramClient().request("GET", f"http://graph.instagram.com/{V}/me"
                                                       f"?fields={instagram.ME_FIELDS}&access_token=t")
        self.assertEqual(self.fake.requests, [])


if __name__ == "__main__":
    unittest.main()
