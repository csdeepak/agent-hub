"""Read-only YouTube capability check for one channel (handoff step 7).

Three commands, all run by Deepak in his own terminal:
  setup    asks for his Google OAuth client's ID and secret (a "Desktop app" client) and stores them
           encrypted
  connect  opens Google's own sign-in page; he picks the Google account (or brand channel) and approves
  check    renews the one-hour access token when needed, reads the channel with
           channels.list?mine=true (1 quota unit), and records a compatibility report

Nothing here can upload or change anything. YouTubeClient refuses every request that is not on
READ_ONLY_CALLS, and the default sign-in asks only for youtube.readonly. The tokens and the client
secret stay in secrets/youtube.dpapi (Windows DPAPI): never printed, logged, put in the database or
in the report. Google calls a Desktop client's secret "not treated as a secret"; it is kept encrypted
anyway.

Facts about YouTube below come from Google's documentation, read on 8 and 13 Dec 2026 (DOCS). They are
what Google documents, not what was tested on this channel; the report says which is which.
"""

import secrets as _secrets
import time
import urllib.parse
import webbrowser
from dataclasses import dataclass

from . import livecheck, timeutil
from .db import utcnow
from .livecheck import Call, ProviderError
from .secretstore import SecretStore

PLATFORM = "youtube"
TITLE = "YouTube"
STORE_NAME = "youtube"
ADAPTER = "youtube-data-api-v3"
CALLBACK_PORT = 4322
SCOPE_BASE = "https://www.googleapis.com/auth/"
IDENTITY_SCOPES = (SCOPE_BASE + "youtube.readonly",)
POSTING_SCOPE = SCOPE_BASE + "youtube.upload"
ANALYTICS_SCOPE = SCOPE_BASE + "yt-analytics.readonly"
CHANNEL_PARTS = "snippet,status,contentDetails"
CLI = r".venv\Scripts\python -m content_system youtube"
REFRESH_MARGIN_S = 300           # renew the access token when less than 5 minutes are left
TESTING_DAYS = 7                 # Google ends Testing-status sign-ins 7 days after consent
SETUP_SITE = "https://console.cloud.google.com/"
SETUP_PROMPTS = ("Client ID", "Client secret")


@dataclass(frozen=True)
class Endpoints:
    auth_base: str = "https://accounts.google.com"
    token_base: str = "https://oauth2.googleapis.com"
    api_base: str = "https://www.googleapis.com"

    @property
    def authorize(self):
        return self.auth_base + "/o/oauth2/v2/auth"

    @property
    def token(self):
        return self.token_base + "/token"

    @property
    def channels(self):
        return self.api_base + "/youtube/v3/channels"


LIVE = Endpoints()
# The browser talks to accounts.google.com; this process only needs the token endpoint and the API.
NETWORK_ALLOW = [("oauth2.googleapis.com", 443), ("www.googleapis.com", 443)]

READ_ONLY_CALLS = (
    # Swap the sign-in code for tokens, or renew the one-hour access token. Changes nothing on YouTube.
    Call("POST", "token", "/token"),
    # Read the signed-in channel. 1 quota unit.
    Call("GET", "api", "/youtube/v3/channels", frozenset({"part", "mine"}),
         (("part", CHANNEL_PARTS), ("mine", "true"))),
)

DOCS_REVIEWED = "2026-12-13"
DOCS = {
    "oauth_desktop": "https://developers.google.com/identity/protocols/oauth2/native-app",
    "refresh_token_expiry": "https://developers.google.com/identity/protocols/oauth2",
    "testing_status": "https://support.google.com/cloud/answer/15549945",
    "channels_list": "https://developers.google.com/youtube/v3/docs/channels/list",
    "channels": "https://developers.google.com/youtube/v3/docs/channels",
    "quota": "https://developers.google.com/youtube/v3/determine_quota_cost",
    "quota_audit": "https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits",
    "revision_history": "https://developers.google.com/youtube/v3/revision_history",
    "videos_insert": "https://developers.google.com/youtube/v3/docs/videos/insert",
    "videos": "https://developers.google.com/youtube/v3/docs/videos",
    "thumbnails_set": "https://developers.google.com/youtube/v3/docs/thumbnails/set",
    "captions_insert": "https://developers.google.com/youtube/v3/docs/captions/insert",
    "shorts": "https://support.google.com/youtube/answer/12779649",
    "analytics": "https://developers.google.com/youtube/analytics/reference",
}

# What youtube.upload allows, per Google's docs. "documented" = from the docs only.
POSTING_FORMATS = [
    {"format": "short",
     "limits": "video up to 3 minutes with a square or vertical aspect ratio; YouTube classifies it as a Short "
               "(the API has no Shorts flag). File up to 256 GiB; title up to 100 characters, description up "
               "to 5,000"},
    {"format": "public_unlisted_or_private_upload",
     "limits": "privacyStatus on upload. Since 2 Nov 2026 uploads from unverified API projects are no longer "
               "forced private"},
    {"format": "scheduled_publish",
     "limits": "privacyStatus private plus status.publishAt, set in the upload request; a time in the past "
               "publishes at once"},
    {"format": "custom_thumbnail",
     "limits": "thumbnails.set, 50 units; Shorts thumbnails since 3 Nov 2026; up to 50 MB"},
    {"format": "ai_disclosure", "limits": "status.containsSyntheticMedia in the upload request"},
]

MANUAL = [
    {"feature": "channel analytics",
     "reason": "needs the yt-analytics.readonly scope, which step 7 does not ask for; it comes with the "
               "analytics step"},
    {"feature": "changes after upload (privacy, schedule, title) and caption files",
     "reason": "videos.update and captions.insert need the broader youtube or youtube.force-ssl scope, not "
               "youtube.upload. Plan step 8 so the approved version is final at upload, or do these in "
               "YouTube Studio"},
]

BLOCKED = [
    {"feature": "community posts", "reason": "the posts resource is a pilot only (revision history, 16 Nov 2026)"},
]

LIMITS = {
    "uploads_per_day": 100,
    "upload_cost": "1 unit from its own Video Uploads bucket",
    "other_units_per_day": 10000,
    "this_check_costs": "1 unit (channels.list); renewing the token costs none",
    "quota_resets": "midnight Pacific Time (13:30 IST in winter, 12:30 IST in summer)",
    "more_quota": "only through an API compliance audit; not needed for one Short a day",
    "access_token_lifetime": "1 hour; check renews it with the refresh token",
    "refresh_token": "ends 7 days after consent while the Google app is External and in Testing; also when "
                     "unused for 6 months, when you remove the app's access, or when the account has more "
                     "than 100 refresh tokens for this client",
    "source": DOCS["quota"],
}

FEES = {
    "amount": None,
    "note": "No fee is listed on the YouTube Data API pages read; use is limited by the daily quota, not billed. "
            "Nothing was charged or bought.",
}


class YouTubeError(ProviderError):
    pass


class YouTubeClient(livecheck.ReadOnlyClient):
    """HTTP client that can only make the calls in READ_ONLY_CALLS."""

    provider = "Google"
    error = YouTubeError

    def __init__(self, endpoints: Endpoints = LIVE):
        super().__init__({"token": endpoints.token_base, "api": endpoints.api_base}, READ_ONLY_CALLS)
        self.endpoints = endpoints

    def exchange_code(self, code, client_id, client_secret, redirect_uri, code_verifier) -> dict:
        return self.request("POST", self.endpoints.token, form={
            "grant_type": "authorization_code", "code": code, "client_id": client_id,
            "client_secret": client_secret, "redirect_uri": redirect_uri, "code_verifier": code_verifier})

    def refresh(self, refresh_token, client_id, client_secret) -> dict:
        return self.request("POST", self.endpoints.token, form={
            "grant_type": "refresh_token", "refresh_token": refresh_token, "client_id": client_id,
            "client_secret": client_secret})

    def my_channel(self, access_token) -> dict:
        return self.request("GET", self.endpoints.channels, bearer=access_token,
                            params={"part": CHANNEL_PARTS, "mine": "true"})


def redirect_uri(port: int = CALLBACK_PORT) -> str:
    # Google's loopback form for Desktop clients: the IP literal, any port, no registration needed.
    return f"http://127.0.0.1:{port}/"


def short_scopes(values) -> list:
    return [s.removeprefix(SCOPE_BASE) for s in values]


# setup ---------------------------------------------------------------------------------------

def save_app(store: SecretStore, client_id: str, client_secret: str):
    return livecheck.save_app(store, STORE_NAME, client_id, client_secret)


def setup_steps(port: int = CALLBACK_PORT) -> list:
    return [
        f"At {SETUP_SITE} create a project (any name), then APIs & Services > Library: enable "
        "'YouTube Data API v3'.",
        "Google Auth Platform > Audience: if 'Personal' is offered, pick it (only your account can sign in and "
        "sign-ins do not expire after 7 days). Otherwise pick 'External', keep it in Testing and add your own "
        "Google account as a test user; Testing sign-ins end after 7 days.",
        "Google Auth Platform > Clients > Create client: application type 'Desktop app'. Keep the window with "
        "the Client ID and Client secret open. No redirect URL is needed: Desktop clients accept "
        f"{redirect_uri(port)}.",
        f"In work\\content-system run `{CLI} setup` and paste the Client ID and Client secret when asked.",
        f"Run `{CLI} connect` and sign in with the Google account that owns the channel. Google may say it "
        "has not verified the app: it is your own app, so choose Advanced and continue.",
    ]


# connect -------------------------------------------------------------------------------------

def connect(store: SecretStore, endpoints: Endpoints = LIVE, port: int = CALLBACK_PORT,
            with_posting_scope: bool = False, open_browser=webbrowser.open, timeout_s: int = 300,
            redirect: str | None = None, paste=None) -> dict:
    """Run Google's sign-in (with PKCE) in the browser and store the tokens. Returns a summary without secrets."""
    app = store.load(STORE_NAME)
    if not app.get("client_id") or not app.get("client_secret"):
        raise YouTubeError(f"no Google OAuth client saved yet: run `{CLI} setup` first")
    scopes = list(IDENTITY_SCOPES) + ([POSTING_SCOPE] if with_posting_scope else [])
    state = _secrets.token_urlsafe(24)
    verifier, challenge = livecheck.pkce_pair()
    uri = redirect or redirect_uri(port)
    auth_url = endpoints.authorize + "?" + urllib.parse.urlencode({
        "client_id": app["client_id"], "redirect_uri": uri, "response_type": "code",
        "scope": " ".join(scopes), "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256"}, quote_via=urllib.parse.quote)
    code = livecheck.sign_in(TITLE, auth_url, uri, state, open_browser, timeout_s, paste, YouTubeError)

    client = YouTubeClient(endpoints)
    token = client.exchange_code(code, app["client_id"], app["client_secret"], uri, verifier)
    access = token.get("access_token")
    if not access:
        raise YouTubeError("Google's token answer had no access token; nothing was stored")
    now = time.time()
    granted = livecheck.scopes(token.get("scope")) or scopes
    changes = dict(access_token=access, access_token_expires_at=livecheck.iso(now + int(token.get("expires_in", 0))),
                   refresh_token=token.get("refresh_token"), granted_scopes=granted, requested_scopes=scopes,
                   connected_at=utcnow(), refresh_token_expires_at=None)
    if token.get("refresh_token_expires_in"):
        changes["refresh_token_expires_at"] = livecheck.iso(now + int(token["refresh_token_expires_in"]))
    # Any id_token is not kept.
    store.update(STORE_NAME, **changes)
    return {"connected": True, "requested_scopes": short_scopes(scopes), "granted_scopes": short_scopes(granted),
            "refresh_token": "stored" if token.get("refresh_token") else "missing: check works for one hour only",
            "stored_in": str(store.path(STORE_NAME))}


def forget(store: SecretStore) -> bool:
    return store.delete(STORE_NAME)


# check ---------------------------------------------------------------------------------------

def _base_report(status: str, now: str) -> dict:
    report = livecheck.base_report(PLATFORM, ADAPTER, status, now, DOCS_REVIEWED)
    report.update({
        "version": {
            "api": "YouTube Data API v3",
            "note": "no dated versions; changes are announced in the revision history (newest entry read: "
                    "16 Nov 2026)",
        },
        "limits": LIMITS,
        "fees": FEES,
        "simulated": ["the demo account 'demo-yt-channel' still posts only to the fake provider until step 8"],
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
    """Read-only compatibility report for the signed-in channel. Saves it when conn is given."""
    now = now or utcnow()
    try:
        app = store.load(STORE_NAME)
    except Exception as e:
        report = _base_report("error", now)
        report["error"] = livecheck.redact(str(e))
        return livecheck.save(conn, report)

    report = _base_report("ok", now)
    if not app.get("client_id") or not app.get("client_secret"):
        report["next_steps"] = setup_steps()
        report["status"], report["account"] = "not_configured", None
        report["blocked"].insert(0, livecheck.all_blocked("no Google OAuth client saved; the offline demo is "
                                                          "unaffected"))
        return livecheck.save(conn, report)
    if not app.get("access_token") and not app.get("refresh_token"):
        return _stop(report, conn, "needs_sign_in", "not signed in yet",
                     f"Run `{CLI} connect` and sign in on Google's own page.")

    client = YouTubeClient(endpoints)
    access, access_expires = app.get("access_token"), app.get("access_token_expires_at")
    granted = app.get("granted_scopes", [])
    renewed = False
    seconds_left = (livecheck.epoch(access_expires) - livecheck.epoch(now)) if access_expires else -1
    if not access or seconds_left < REFRESH_MARGIN_S:
        if not app.get("refresh_token"):
            return _stop(report, conn, "needs_sign_in", "the access token expired and there is no refresh token",
                         f"Run `{CLI} connect` to sign in again.")
        try:
            fresh = client.refresh(app["refresh_token"], app["client_id"], app["client_secret"])
        except YouTubeError as e:
            if e.status in (400, 401) and isinstance(e.body, dict) and e.body.get("error") == "invalid_grant":
                report["token"] = {"status": "expired or revoked", "source": "Google token endpoint (invalid_grant)",
                                   "connected_at": app.get("connected_at")}
                return _stop(report, conn, "needs_sign_in",
                             "Google no longer accepts this sign-in; drafts and the local queue are kept",
                             f"Run `{CLI} connect` to sign in again. If this keeps happening after about 7 days, "
                             "the Google app is in Testing: switch its audience to 'Personal' if offered.")
            report["status"], report["error"] = "error", str(e)
            return livecheck.save(conn, report)
        access = fresh.get("access_token")
        if not access:
            report["status"], report["error"] = "error", "Google's renewal answer had no access token"
            return livecheck.save(conn, report)
        access_expires = livecheck.iso(livecheck.epoch(now) + int(fresh.get("expires_in", 0)))
        granted = livecheck.scopes(fresh.get("scope")) or granted
        store.update(STORE_NAME, access_token=access, access_token_expires_at=access_expires, granted_scopes=granted)
        renewed = True

    connected_at = app.get("connected_at")
    report["token"] = {
        "status": "active",
        "access_token_expires_at": access_expires,
        "renewed_now": renewed,
        "refresh_token": "stored" if app.get("refresh_token") else "missing",
        "refresh_token_expires_at": app.get("refresh_token_expires_at"),
        "connected_at": connected_at,
        "connected_local": timeutil.utc_to_local(connected_at) if connected_at else None,
        "source": "Google token endpoint (Google documents no token-info call for this; scopes come from "
                  "the token answers)",
    }
    report["scopes"] = {
        "granted": short_scopes(granted),
        "requested_at_sign_in": short_scopes(app.get("requested_scopes", [])),
        "needed_for_identity": short_scopes(IDENTITY_SCOPES),
        "needed_for_posting": short_scopes([POSTING_SCOPE]),
        "needed_for_analytics": short_scopes([ANALYTICS_SCOPE]),
    }

    try:
        data = client.my_channel(access)
    except YouTubeError as e:
        if e.status == 401:
            return _stop(report, conn, "needs_sign_in", "Google rejected the access token",
                         f"Run `{CLI} connect` to sign in again.")
        report["status"], report["error"] = "error", str(e)
        if e.status == 403:
            report["next_steps"] = ["If the error mentions the API being disabled or not configured, enable "
                                    "'YouTube Data API v3' in the same Google Cloud project, then run check again."]
        return livecheck.save(conn, report)

    items = data.get("items") or []
    report["warnings"] = []
    if not items:
        report["status"], report["account"] = "error", None
        report["error"] = ("this Google account has no YouTube channel. Sign in with the account (or pick the "
                           "brand channel) that owns it")
        report["next_steps"] = [f"Run `{CLI} connect` and choose the channel's account."]
        return livecheck.save(conn, report)
    if len(items) > 1:
        report["warnings"].append("Google returned more than one channel; the first is reported")

    channel = items[0]
    snippet, status = channel.get("snippet", {}), channel.get("status", {})
    long_uploads = status.get("longUploadsStatus")
    report["account"] = {
        "account_ref": f"youtube:{channel.get('id')}",
        "kind": "channel",
        "channel_id": channel.get("id"),
        "title": snippet.get("title"),
        "handle": snippet.get("customUrl"),
        "country": snippet.get("country"),
        "created_at": snippet.get("publishedAt"),
        "privacy_status": status.get("privacyStatus"),
        "made_for_kids": status.get("madeForKids"),
        "self_declared_made_for_kids": status.get("selfDeclaredMadeForKids"),
        "long_uploads": long_uploads,
        "long_uploads_note": {
            "allowed": "videos over 15 minutes are allowed",
            "eligible": "videos over 15 minutes need phone verification at youtube.com/verify",
            "disallowed": "videos over 15 minutes are not available to this channel",
        }.get(long_uploads, "not reported") + "; Shorts (up to 3 minutes) are not affected",
        "uploads_playlist": channel.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads"),
        "source": f"GET /youtube/v3/channels?part={CHANNEL_PARTS}&mine=true (1 quota unit)",
    }
    if status.get("privacyStatus") == "private":
        report["warnings"].append("the channel itself is private, so nothing on it is publicly visible")
    if connected_at and not app.get("refresh_token_expires_at"):
        age = (livecheck.epoch(now) - livecheck.epoch(connected_at)) / 86400
        if TESTING_DAYS - 2 <= age < TESTING_DAYS:
            report["warnings"].append(
                f"signed in {age:.1f} days ago: if the Google app is External and in Testing, this sign-in ends "
                f"7 days after consent. Run `{CLI} connect` again then, or use the 'Personal' audience")

    can_post = POSTING_SCOPE in granted
    report["supported_documented"] = [
        dict(f, status="documented for youtube.upload; untested on this channel") for f in POSTING_FORMATS
    ] if can_post else []
    if not can_post:
        report["blocked"].insert(0, {
            "feature": "posting (" + ", ".join(f["format"] for f in POSTING_FORMATS) + ")",
            "reason": "this sign-in has no youtube.upload, so it cannot upload. That is the default for step 7. "
                      f"Step 8 signs in again with `{CLI} connect --with-posting-scope`.",
            "formats_documented": POSTING_FORMATS,
        })
    return livecheck.save(conn, report)


def latest(conn) -> dict | None:
    return livecheck.latest(conn, PLATFORM)


def summary_lines(report: dict) -> list:
    """Short human-readable view of a report (no secrets are in the report to begin with)."""
    lines = [f"YouTube check: {report['status']}  ({report['checked_at_local']})", report["label"]]
    if report.get("account"):
        a = report["account"]
        lines.append(f"Channel: {a['title']} ({a['handle'] or a['channel_id']}), {a['privacy_status']}; "
                     f"long uploads: {a['long_uploads']}")
    if report.get("token"):
        t = report["token"]
        lines.append(f"Sign-in: {t['status']}; refresh token {t.get('refresh_token', 'unknown')}"
                     + ("; access token renewed now" if t.get("renewed_now") else ""))
    if report.get("scopes"):
        lines.append("Scopes granted: " + (", ".join(report["scopes"]["granted"]) or "none"))
    lines.append(f"API: {report['version']['api']}; quota: 100 uploads plus 10,000 other units a day")
    return lines + livecheck.summary_tail(report, "none listed; use is limited by quota")
