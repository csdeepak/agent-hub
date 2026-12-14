"""Read-only Instagram capability check for one professional account (handoff step 7).

Uses the Instagram API with Instagram Login (graph.instagram.com): no Facebook Page needed. Three
commands, all run by Deepak in his own terminal:
  setup    asks for the Instagram app ID and Instagram app secret and stores them encrypted
  connect  opens Instagram's own sign-in page; he signs in and approves there. The one-hour token is
           swapped at once for a 60-day one
  check    renews the 60-day token once it is a day old, reads the account (and, with the posting
           scope, the live publishing quota), and records a compatibility report

Nothing here can publish. InstagramClient refuses every request that is not on READ_ONLY_CALLS, and
the default sign-in asks only for instagram_business_basic. Meta puts tokens and the app secret in the
query string of some calls; this module never logs or stores those URLs, and every secret is registered
for redaction. Tokens and the app secret stay in secrets/instagram.dpapi (Windows DPAPI).

Facts about Instagram below come from Meta's documentation, read on 8 and 13 Dec 2026 (DOCS). They are
what Meta documents, not what was tested on this account; the report says which is which.
"""

import re
import secrets as _secrets
import time
import urllib.parse
import webbrowser
from dataclasses import dataclass

from . import livecheck, timeutil
from .db import utcnow
from .livecheck import Call, ProviderError
from .secretstore import SecretStore
from .vault import register

PLATFORM = "instagram"
TITLE = "Instagram"
STORE_NAME = "instagram"
ADAPTER = "instagram-api-instagram-login"
CALLBACK_PORT = 4323
CALLBACK_PATH = "/instagram/callback"
GRAPH_VERSION = "v27.0"  # newest Graph API version, introduced 4 Nov 2026
IDENTITY_SCOPES = ("instagram_business_basic",)
POSTING_SCOPE = "instagram_business_content_publish"
INSIGHTS_SCOPE = "instagram_business_manage_insights"
ME_FIELDS = "id,user_id,username,name,account_type,followers_count,follows_count,media_count"
LIMIT_FIELDS = "quota_usage,config"
PROFESSIONAL_TYPES = {"BUSINESS": "business", "MEDIA_CREATOR": "creator"}
CLI = r".venv\Scripts\python -m content_system instagram"
RENEW_AFTER_S = 86400  # Meta renews a long-lived token only once it is at least 24 hours old
RENEW_WARNING_DAYS = 7
SETUP_SITE = "https://developers.facebook.com/apps"
SETUP_PROMPTS = ("Instagram app ID", "Instagram app secret")


@dataclass(frozen=True)
class Endpoints:
    auth_base: str = "https://www.instagram.com"
    token_base: str = "https://api.instagram.com"
    graph_base: str = "https://graph.instagram.com"

    @property
    def authorize(self):
        return self.auth_base + "/oauth/authorize"

    @property
    def token(self):
        return self.token_base + "/oauth/access_token"

    @property
    def long_lived(self):
        return self.graph_base + "/access_token"

    @property
    def refresh(self):
        return self.graph_base + "/refresh_access_token"

    @property
    def me(self):
        return f"{self.graph_base}/{GRAPH_VERSION}/me"

    def publishing_limit(self, ig_user_id):
        return f"{self.graph_base}/{GRAPH_VERSION}/{ig_user_id}/content_publishing_limit"


LIVE = Endpoints()
# The browser talks to www.instagram.com; this process only needs the token host and the Graph API.
NETWORK_ALLOW = [("api.instagram.com", 443), ("graph.instagram.com", 443)]

_V = re.escape(GRAPH_VERSION)
READ_ONLY_CALLS = (
    # Swap the sign-in code for a one-hour token.
    Call("POST", "token", "/oauth/access_token"),
    # Swap the one-hour token for a 60-day one, and renew that. These change nothing on the account.
    Call("GET", "graph", "/access_token", frozenset({"grant_type", "client_secret", "access_token"}),
         (("grant_type", "ig_exchange_token"),)),
    Call("GET", "graph", "/refresh_access_token", frozenset({"grant_type", "access_token"}),
         (("grant_type", "ig_refresh_token"),)),
    # Read the account, and how many API posts it has left in the current 24 hours.
    Call("GET", "graph", f"/{GRAPH_VERSION}/me", frozenset({"fields", "access_token"}), (("fields", ME_FIELDS),)),
    Call("GET", "graph", re.compile(rf"/{_V}/[0-9]+/content_publishing_limit"),
         frozenset({"fields", "access_token"}), (("fields", LIMIT_FIELDS),)),
)

DOCS_REVIEWED = "2026-12-13"
DOCS = {
    "overview": "https://developers.facebook.com/docs/instagram-platform/overview",
    "business_login": "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login",
    "get_started": "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/get-started",
    "access_token": "https://developers.facebook.com/docs/instagram-platform/reference/access_token",
    "refresh_access_token": "https://developers.facebook.com/docs/instagram-platform/reference/refresh_access_token",
    "me": "https://developers.facebook.com/docs/instagram-platform/reference/me",
    "content_publishing": "https://developers.facebook.com/docs/instagram-platform/content-publishing",
    "publishing_limit": "https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit",
    "media": "https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media",
    "app_review": "https://developers.facebook.com/docs/instagram-platform/app-review",
    "app_modes": "https://developers.facebook.com/docs/development/build-and-test/app-modes",
    "graph_changelog": "https://developers.facebook.com/docs/graph-api/changelog",
    "instagram_changelog": "https://developers.facebook.com/documentation/instagram-platform/changelog",
}

# What instagram_business_content_publish allows, per Meta's docs. "documented" = from the docs only.
POSTING_FORMATS = [
    {"format": "reel",
     "limits": "MP4 or MOV, H.264 or HEVC, AAC audio, 23 to 60 fps, up to 1920 px wide, 3 s to 15 min, up to "
               "300 MB, 9:16 recommended; caption up to 2,200 characters, 30 hashtags and 20 @ tags. The file "
               "must be at a public URL when the container is created"},
    {"format": "image_post", "limits": "JPEG only"},
    {"format": "carousel", "limits": "counts as one post toward the publishing limit"},
    {"format": "trial_reel", "limits": "trial_params MANUAL or SS_PERFORMANCE (since 3 Dec 2025)"},
    {"format": "ai_label", "limits": "is_ai_generated=true on the container applies Meta's AI info label "
                                     "(since 22 Jun 2026)"},
]

MANUAL = [
    {"feature": "scheduled publishing",
     "reason": "the API has no scheduling parameter; the local queue holds the approved post until its time"},
    {"feature": "account insights",
     "reason": "instagram_business_manage_insights is not asked for in step 7; it comes with the analytics step"},
]

BLOCKED = [
    {"feature": "uploading the video file straight from this laptop",
     "reason": "resumable upload is only for Facebook Login apps; with Instagram Login the video must be at a "
               "public URL when the container is created, so step 8 needs a short-lived public link"},
    {"feature": "licensed music from Instagram's audio library",
     "reason": "the Audio API (1 Jun 2026) is for Facebook Login apps only"},
]

LIMITS = {
    "published_posts_per_24h": "50 or 100: Meta's pages disagree. With the posting scope, check reads the live "
                               "number (see limits_live)",
    "api_calls": "4,800 x impressions per 24 hours per account",
    "token_lifetime_days": 60,
    "token_renewal": "check renews the token once it is 24 hours old; an expired token cannot be renewed",
    "sign_in_code": "valid 1 hour, single use",
    "source": DOCS["content_publishing"],
}

FEES = {
    "amount": None,
    "note": "No fee is listed on the Instagram Platform pages read. An app that serves only your own account "
            "needs Standard Access, with no App Review; Business Verification is only for Advanced Access. "
            "Nothing was charged or bought.",
}


class InstagramError(ProviderError):
    pass


class InstagramClient(livecheck.ReadOnlyClient):
    """HTTP client that can only make the calls in READ_ONLY_CALLS."""

    provider = "Instagram"
    error = InstagramError

    def __init__(self, endpoints: Endpoints = LIVE):
        super().__init__({"token": endpoints.token_base, "graph": endpoints.graph_base}, READ_ONLY_CALLS)
        self.endpoints = endpoints

    def exchange_code(self, code, client_id, client_secret, redirect_uri) -> dict:
        answer = self.request("POST", self.endpoints.token, form={
            "client_id": client_id, "client_secret": client_secret, "grant_type": "authorization_code",
            "redirect_uri": redirect_uri, "code": code})
        if isinstance(answer.get("data"), list) and answer["data"]:
            answer = answer["data"][0]  # Meta documents the answer wrapped in "data"
        return answer

    def long_lived(self, short_token, client_secret) -> dict:
        return self.request("GET", self.endpoints.long_lived, params={
            "grant_type": "ig_exchange_token", "client_secret": client_secret, "access_token": short_token})

    def refresh(self, token) -> dict:
        return self.request("GET", self.endpoints.refresh, params={
            "grant_type": "ig_refresh_token", "access_token": token})

    def me(self, token) -> dict:
        return self.request("GET", self.endpoints.me, params={"fields": ME_FIELDS, "access_token": token})

    def publishing_limit(self, ig_user_id, token) -> dict:
        return self.request("GET", self.endpoints.publishing_limit(ig_user_id),
                            params={"fields": LIMIT_FIELDS, "access_token": token})


def redirect_uri(port: int = CALLBACK_PORT) -> str:
    return f"http://localhost:{port}{CALLBACK_PATH}"


def _token_invalid(e: ProviderError) -> bool:
    """Meta's OAuthException code 190: the token expired, was revoked, or the password changed."""
    err = e.body.get("error") if isinstance(e.body, dict) else None
    return e.status in (400, 401) and isinstance(err, dict) and err.get("code") == 190


# setup ---------------------------------------------------------------------------------------

def save_app(store: SecretStore, client_id: str, client_secret: str):
    return livecheck.save_app(store, STORE_NAME, client_id, client_secret)


def setup_steps(port: int = CALLBACK_PORT) -> list:
    return [
        "In the Instagram app, switch your account to a professional account (Creator or Business). "
        "Instagram Login works only with professional accounts.",
        f"At {SETUP_SITE} create an app with the Instagram use case, then open Instagram > "
        "'API setup with Instagram login'.",
        "Add your Instagram account as an Instagram tester (App roles) and accept the invite in Instagram if "
        "asked: an app in Development mode only lets role users sign in.",
        f"Business login settings > OAuth redirect URIs: add {redirect_uri(port)} (if Meta insists on https, add "
        f"https://localhost:{port}{CALLBACK_PATH} instead and run connect with --redirect-uri set to it).",
        f"In work\\content-system run `{CLI} setup` and paste the Instagram app ID and Instagram app secret "
        "from that page (not the Meta app ID).",
        f"Run `{CLI} connect` and sign in on Instagram's own page.",
    ]


# connect -------------------------------------------------------------------------------------

def connect(store: SecretStore, endpoints: Endpoints = LIVE, port: int = CALLBACK_PORT,
            with_posting_scope: bool = False, open_browser=webbrowser.open, timeout_s: int = 300,
            redirect: str | None = None, paste=None) -> dict:
    """Run Instagram's sign-in in the browser and store a 60-day token. Returns a summary without secrets."""
    app = store.load(STORE_NAME)
    if not app.get("client_id") or not app.get("client_secret"):
        raise InstagramError(f"no Instagram app saved yet: run `{CLI} setup` first")
    scopes = list(IDENTITY_SCOPES) + ([POSTING_SCOPE] if with_posting_scope else [])
    state = _secrets.token_urlsafe(24)
    uri = redirect or redirect_uri(port)
    auth_url = endpoints.authorize + "?" + urllib.parse.urlencode({
        "client_id": app["client_id"], "redirect_uri": uri, "response_type": "code",
        "scope": ",".join(scopes), "state": state}, quote_via=urllib.parse.quote)
    code = livecheck.sign_in(TITLE, auth_url, uri, state, open_browser, timeout_s, paste, InstagramError)

    client = InstagramClient(endpoints)
    short = client.exchange_code(code, app["client_id"], app["client_secret"], uri)
    short_token = short.get("access_token")
    if not short_token:
        raise InstagramError("Instagram's token answer had no access token; nothing was stored")
    register(short_token)
    granted = livecheck.scopes(short.get("permissions")) or scopes
    long = client.long_lived(short_token, app["client_secret"])
    token = long.get("access_token")
    if not token:
        raise InstagramError("Instagram did not swap the one-hour token for a 60-day one; nothing was stored")
    now = time.time()
    expires_at = livecheck.iso(now + int(long.get("expires_in", 0)))
    store.update(STORE_NAME, access_token=token, token_expires_at=expires_at, token_issued_at=livecheck.iso(now),
                 granted_scopes=granted, requested_scopes=scopes, connected_at=utcnow())
    return {"connected": True, "requested_scopes": scopes, "granted_scopes": granted,
            "token_expires_at": expires_at, "token_expires_local": timeutil.utc_to_local(expires_at),
            "stored_in": str(store.path(STORE_NAME))}


def forget(store: SecretStore) -> bool:
    return store.delete(STORE_NAME)


# check ---------------------------------------------------------------------------------------

def _base_report(status: str, now: str) -> dict:
    report = livecheck.base_report(PLATFORM, ADAPTER, status, now, DOCS_REVIEWED)
    report.update({
        "version": {
            "graph_api": GRAPH_VERSION,
            "note": "newest Graph API version, introduced 4 Nov 2026; Meta keeps versions about two years "
                    "(v25.0 runs until 29 Jul 2028)",
        },
        "limits": LIMITS,
        "fees": FEES,
        "simulated": ["the demo account 'demo-ig-creator' still posts only to the fake provider until step 8"],
        "manual": MANUAL,
        "blocked": list(BLOCKED),
        "docs": DOCS,
    })
    return report


def _stop(report, conn, status, reason, next_step):
    report["status"] = status
    report["account"] = None
    report["next_steps"] = [next_step]
    report["blocked"].insert(0, livecheck.all_blocked(reason))
    return livecheck.save(conn, report)


def check(store: SecretStore, endpoints: Endpoints = LIVE, conn=None, now: str | None = None) -> dict:
    """Read-only compatibility report for the signed-in account. Saves it when conn is given."""
    now = now or utcnow()
    try:
        app = store.load(STORE_NAME)
    except Exception as e:
        report = _base_report("error", now)
        report["error"] = livecheck.redact(str(e))
        return livecheck.save(conn, report)

    report = _base_report("ok", now)
    if not app.get("client_id") or not app.get("client_secret"):
        report["status"], report["account"] = "not_configured", None
        report["next_steps"] = setup_steps()
        report["blocked"].insert(0, livecheck.all_blocked("no Instagram app saved; the offline demo is unaffected"))
        return livecheck.save(conn, report)
    if not app.get("access_token"):
        return _stop(report, conn, "needs_sign_in", "not signed in yet",
                     f"Run `{CLI} connect` and sign in on Instagram's own page.")

    client = InstagramClient(endpoints)
    token, expires_at = app["access_token"], app.get("token_expires_at")
    granted = app.get("granted_scopes", [])
    report["warnings"] = []
    left = livecheck.days_left(expires_at, now)
    if left is not None and left <= 0:
        report["token"] = {"status": "expired", "expires_at": expires_at, "source": "stored expiry time"}
        return _stop(report, conn, "needs_sign_in", "the 60-day token expired; drafts and the local queue are kept",
                     f"Run `{CLI} connect` to sign in again (an expired token cannot be renewed).")

    renewed = False
    issued_at = app.get("token_issued_at")
    if issued_at and livecheck.epoch(now) - livecheck.epoch(issued_at) >= RENEW_AFTER_S:
        try:
            fresh = client.refresh(token)
        except InstagramError as e:
            if _token_invalid(e):
                report["token"] = {"status": "expired or revoked", "source": "Instagram token renewal (code 190)"}
                return _stop(report, conn, "needs_sign_in",
                             "Instagram no longer accepts this token; drafts and the local queue are kept",
                             f"Run `{CLI} connect` to sign in again.")
            report["warnings"].append(f"could not renew the token this time: {e}")
        else:
            if fresh.get("access_token"):
                token = fresh["access_token"]
                expires_at = livecheck.iso(livecheck.epoch(now) + int(fresh.get("expires_in", 0)))
                store.update(STORE_NAME, access_token=token, token_expires_at=expires_at, token_issued_at=now)
                renewed = True

    report["token"] = {
        "status": "active",
        "expires_at": expires_at,
        "expires_local": timeutil.utc_to_local(expires_at) if expires_at else None,
        "days_left": livecheck.days_left(expires_at, now),
        "renewed_now": renewed,
        "source": "stored expiry from Instagram's token answers (Meta documents no token-info call for "
                  "Instagram Login)",
    }
    report["scopes"] = {
        "granted": granted,
        "requested_at_sign_in": app.get("requested_scopes", []),
        "needed_for_identity": list(IDENTITY_SCOPES),
        "needed_for_posting": [POSTING_SCOPE],
        "needed_for_insights": [INSIGHTS_SCOPE],
    }

    try:
        me = client.me(token)
    except InstagramError as e:
        if _token_invalid(e):
            return _stop(report, conn, "needs_sign_in", "Instagram rejected the token",
                         f"Run `{CLI} connect` to sign in again.")
        report["status"], report["error"] = "error", str(e)
        return livecheck.save(conn, report)

    ig_id = str(me.get("user_id") or me.get("id") or "")
    account_type = (me.get("account_type") or "").upper()
    report["account"] = {
        "account_ref": f"instagram:{ig_id}" if ig_id else None,
        "kind": PROFESSIONAL_TYPES.get(account_type, account_type.lower() or None),
        "ig_user_id": ig_id or None,
        "username": me.get("username"),
        "name": me.get("name"),
        "account_type": me.get("account_type"),
        "followers": me.get("followers_count"),
        "follows": me.get("follows_count"),
        "media_count": me.get("media_count"),
        "source": f"GET /{GRAPH_VERSION}/me",
    }
    if account_type and account_type not in PROFESSIONAL_TYPES:
        report["warnings"].append(f"account type {me.get('account_type')!r} is not Business or Creator; "
                                  "Instagram Login publishing needs a professional account")
    days = report["token"]["days_left"]
    if days is not None and days <= RENEW_WARNING_DAYS and not renewed:
        report["warnings"].append(f"token expires within a week: run `{CLI} check` again after it is a day old, "
                                  f"or `{CLI} connect`")

    can_post = POSTING_SCOPE in granted
    if can_post and ig_id.isdigit():
        try:
            limit = client.publishing_limit(ig_id, token)
            entry = limit["data"][0] if isinstance(limit.get("data"), list) and limit["data"] else limit
            config = entry.get("config") or {}
            report["limits_live"] = {
                "posts_used_last_24h": entry.get("quota_usage"),
                "posts_allowed": config.get("quota_total"),
                "window_seconds": config.get("quota_duration"),
                "source": f"GET /{GRAPH_VERSION}/<ig_user_id>/content_publishing_limit",
            }
        except InstagramError as e:
            report["warnings"].append(f"could not read the publishing quota: {e}")
    report["supported_documented"] = [
        dict(f, status="documented for instagram_business_content_publish; untested on this account")
        for f in POSTING_FORMATS
    ] if can_post else []
    if not can_post:
        report["blocked"].insert(0, {
            "feature": "posting (" + ", ".join(f["format"] for f in POSTING_FORMATS) + ")",
            "reason": "this token has no instagram_business_content_publish, so it cannot publish. That is the "
                      f"default for step 7. Step 8 signs in again with `{CLI} connect --with-posting-scope`.",
            "formats_documented": POSTING_FORMATS,
        })
    return livecheck.save(conn, report)


def latest(conn) -> dict | None:
    return livecheck.latest(conn, PLATFORM)


def summary_lines(report: dict) -> list:
    """Short human-readable view of a report (no secrets are in the report to begin with)."""
    lines = [f"Instagram check: {report['status']}  ({report['checked_at_local']})", report["label"]]
    if report.get("account"):
        a = report["account"]
        lines.append(f"Account: @{a['username']} ({a['account_type']}), {a['followers']} followers, "
                     f"{a['media_count']} posts")
    if report.get("token"):
        t = report["token"]
        lines.append(f"Token: {t['status']}, expires {t.get('expires_local')} ({t.get('days_left')} days left)"
                     + ("; renewed now" if t.get("renewed_now") else ""))
    if report.get("scopes"):
        lines.append("Scopes granted: " + (", ".join(report["scopes"]["granted"]) or "none"))
    if report.get("limits_live"):
        q = report["limits_live"]
        lines.append(f"Publishing quota (live): {q['posts_used_last_24h']} of {q['posts_allowed']} used")
    lines.append(f"Graph API version: {report['version']['graph_api']}")
    return lines + livecheck.summary_tail(report, "none listed; own-account use needs no App Review")
