"""Read-only LinkedIn capability check for one personal account (handoff step 7).

Three commands, all run by Deepak in his own terminal:
  setup    asks for the app's Client ID and Client Secret and stores them encrypted
  connect  opens LinkedIn's own sign-in page in his browser; he signs in and approves there
  check    reads the token's scopes and the member identity, and records a compatibility report

Nothing here can post. LinkedInClient refuses every request that is not on READ_ONLY_CALLS, and
the default sign-in asks only for `openid profile` (who you are), not `w_member_social` (posting).
Tokens and the app secret stay in secrets/linkedin.dpapi (Windows DPAPI). They are never printed,
logged, stored in the database, or put in the report.

Facts about LinkedIn below come from its documentation, read on 13 Dec 2026 (DOCS). They are what
LinkedIn documents, not what was tested on this account; the report says which is which.
"""

import secrets as _secrets
import time
import urllib.parse
import webbrowser
from dataclasses import dataclass

from . import livecheck, timeutil
from .db import utcnow
from .livecheck import Call, ProviderError, WriteBlocked  # noqa: F401  (WriteBlocked is part of this API)
from .secretstore import SecretStore

PLATFORM = "linkedin"
TITLE = "LinkedIn"
STORE_NAME = "linkedin"
ADAPTER = "linkedin-official-api"
CALLBACK_PORT = 4321
CALLBACK_PATH = "/linkedin/callback"
IDENTITY_SCOPES = ("openid", "profile")
POSTING_SCOPE = "w_member_social"
POSTS_API_VERSION = "202611"  # newest listed on the versioning page (updated 16 Nov 2026)
CLI = r".venv\Scripts\python -m content_system linkedin"
RENEW_WARNING_DAYS = 7
SETUP_SITE = "https://www.linkedin.com/developers/apps"
SETUP_PROMPTS = ("Client ID", "Client Secret")


@dataclass(frozen=True)
class Endpoints:
    oauth_base: str = "https://www.linkedin.com"
    api_base: str = "https://api.linkedin.com"

    @property
    def authorize(self):
        return self.oauth_base + "/oauth/v2/authorization"

    @property
    def token(self):
        return self.oauth_base + "/oauth/v2/accessToken"

    @property
    def introspect(self):
        return self.oauth_base + "/oauth/v2/introspectToken"

    @property
    def userinfo(self):
        return self.api_base + "/v2/userinfo"


LIVE = Endpoints()
NETWORK_ALLOW = [("www.linkedin.com", 443), ("api.linkedin.com", 443)]

# The only calls this module may make. Each is a read, or the OAuth exchange that a read needs.
READ_ONLY_CALLS = (
    Call("POST", "oauth", "/oauth/v2/accessToken"),     # swap the sign-in code for a token
    Call("POST", "oauth", "/oauth/v2/introspectToken"),  # read the token's status, scopes and expiry
    Call("GET", "api", "/v2/userinfo"),                  # read who the token belongs to
)

DOCS_REVIEWED = "2026-12-13"
DOCS = {
    "oauth": "https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow",
    "openid": "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2",
    "introspection": "https://learn.microsoft.com/en-us/linkedin/shared/authentication/token-introspection",
    "permissions": "https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access",
    "versioning": "https://learn.microsoft.com/en-us/linkedin/marketing/versioning",
    "posts": "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api",
    "share": "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin",
    "images": "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api",
    "videos": "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api",
    "documents": "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/documents-api",
    "member_analytics": "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/members/post-statistics",
}

# Posting formats LinkedIn documents for w_member_social. "documented" = from the docs only.
POSTING_FORMATS = [
    {"format": "text_post", "limits": "commentary limit commonly 3,000 characters (not stated in the docs read)"},
    {"format": "single_image", "limits": "JPG, GIF (up to 250 frames) or PNG; under 36,152,320 pixels"},
    {"format": "multi_image", "limits": "organic posts only"},
    {"format": "video", "limits": "MP4, 3 s to 30 min, 75 KB to 500 MB; upload in 4 MB parts"},
    {"format": "document", "limits": "PDF, PPT, PPTX, DOC or DOCX; up to 100 MB and 300 pages"},
    {"format": "article_link", "limits": "URL with title and thumbnail"},
    {"format": "poll", "limits": "organic posts only"},
]

MANUAL = [
    {"feature": "scheduled publishing",
     "reason": "the Posts API only accepts PUBLISHED at creation; the local queue holds the post until its time"},
    {"feature": "organic carousel", "reason": "the Posts API says organic carousels are not supported"},
    {"feature": "newsletter or long-form article", "reason": "native editor only; export the approved text (W26)"},
    {"feature": "post analytics",
     "reason": "r_member_postAnalytics is part of the vetted Community Management API; import LinkedIn's own "
               "export instead (W28)"},
]

BLOCKED = [
    {"feature": "reading your own posts by API",
     "reason": "r_member_social is restricted to approved partners"},
    {"feature": "company page posting",
     "reason": "w_organization_social needs the vetted Community Management API and a page admin role"},
    {"feature": "refresh tokens",
     "reason": "only for approved partners; sign in again before the 60-day token expires"},
]

LIMITS = {
    "requests_per_member_per_day": 150,
    "requests_per_app_per_day": 100000,
    "token_lifetime_days": 60,
    "source": DOCS["share"],
}

FEES = {
    "amount": None,
    "note": "No fee is listed on any LinkedIn page read for Sign In with LinkedIn using OpenID Connect or Share "
            "on LinkedIn; both are self-serve products in the Developer Portal. Nothing was charged or bought.",
}


class LinkedInError(ProviderError):
    pass


class LinkedInClient(livecheck.ReadOnlyClient):
    """HTTP client that can only make the calls in READ_ONLY_CALLS."""

    provider = "LinkedIn"
    error = LinkedInError

    def __init__(self, endpoints: Endpoints = LIVE):
        super().__init__({"oauth": endpoints.oauth_base, "api": endpoints.api_base}, READ_ONLY_CALLS)
        self.endpoints = endpoints

    def exchange_code(self, code, client_id, client_secret, redirect_uri) -> dict:
        return self.request("POST", self.endpoints.token, form={
            "grant_type": "authorization_code", "code": code, "client_id": client_id,
            "client_secret": client_secret, "redirect_uri": redirect_uri})

    def introspect(self, token, client_id, client_secret) -> dict:
        return self.request("POST", self.endpoints.introspect, form={
            "client_id": client_id, "client_secret": client_secret, "token": token})

    def userinfo(self, token) -> dict:
        return self.request("GET", self.endpoints.userinfo, bearer=token)


def redirect_uri(port: int = CALLBACK_PORT) -> str:
    return f"http://localhost:{port}{CALLBACK_PATH}"


# setup ---------------------------------------------------------------------------------------

def save_app(store: SecretStore, client_id: str, client_secret: str):
    return livecheck.save_app(store, STORE_NAME, client_id, client_secret)


def setup_steps(port: int = CALLBACK_PORT) -> list:
    return [
        f"Create an app at {SETUP_SITE} (LinkedIn asks for a LinkedIn Page to link it to).",
        "Products tab: add 'Sign In with LinkedIn using OpenID Connect'. Add 'Share on LinkedIn' too if you "
        "want step 8 later; both are self-serve.",
        f"Auth tab: add the redirect URL {redirect_uri(port)} (if LinkedIn insists on https, add "
        f"https://localhost:{port}{CALLBACK_PATH} instead and run connect with --redirect-uri set to it).",
        f"In work\\content-system run `{CLI} setup` and paste the Client ID and Client Secret when asked.",
        f"Run `{CLI} connect` and sign in on LinkedIn's own page.",
    ]


_setup_steps = setup_steps  # older name


# connect -------------------------------------------------------------------------------------

def connect(store: SecretStore, endpoints: Endpoints = LIVE, port: int = CALLBACK_PORT,
            with_posting_scope: bool = False, open_browser=webbrowser.open, timeout_s: int = 300,
            redirect: str | None = None, paste=None) -> dict:
    """Run LinkedIn's sign-in in the browser and store the token. Returns a summary without secrets."""
    app = store.load(STORE_NAME)
    if not app.get("client_id") or not app.get("client_secret"):
        raise LinkedInError(f"no LinkedIn app saved yet: run `{CLI} setup` first")
    scopes = list(IDENTITY_SCOPES) + ([POSTING_SCOPE] if with_posting_scope else [])
    state = _secrets.token_urlsafe(24)
    uri = redirect or redirect_uri(port)
    auth_url = endpoints.authorize + "?" + urllib.parse.urlencode({
        "response_type": "code", "client_id": app["client_id"], "redirect_uri": uri,
        "state": state, "scope": " ".join(scopes)}, quote_via=urllib.parse.quote)
    code = livecheck.sign_in(TITLE, auth_url, uri, state, open_browser, timeout_s, paste, LinkedInError)

    client = LinkedInClient(endpoints)
    token = client.exchange_code(code, app["client_id"], app["client_secret"], uri)
    access = token.get("access_token")
    if not access:
        raise LinkedInError("LinkedIn's token answer had no access token; nothing was stored")
    expires_at = livecheck.iso(time.time() + int(token.get("expires_in", 0)))
    granted = livecheck.scopes(token.get("scope")) or scopes
    # The ID token and any refresh token are not kept: the check reads identity from /v2/userinfo.
    store.update(STORE_NAME, access_token=access, token_expires_at=expires_at,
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
            "posts_api": POSTS_API_VERSION,
            "note": "LinkedIn-Version header for the Posts, Images, Videos and Documents APIs; each version is "
                    "supported for at least a year. Not callable with an identity-only token, so it is first "
                    "exercised by an approved post in step 8. 202601 is sunset on 15 Jan 2027.",
            "other_endpoints": "OAuth 2.0 /oauth/v2, OpenID Connect /v2/userinfo (unversioned)",
        },
        "limits": LIMITS,
        "fees": FEES,
        "simulated": ["the demo account 'demo-li-member' still posts only to the fake provider until step 8"],
        "manual": MANUAL,
        "blocked": list(BLOCKED),
        "docs": DOCS,
    })
    return report


def check(store: SecretStore, endpoints: Endpoints = LIVE, conn=None, now: str | None = None) -> dict:
    """Read-only compatibility report for the signed-in member. Saves it when conn is given."""
    now = now or utcnow()
    try:
        app = store.load(STORE_NAME)
    except Exception as e:
        report = _base_report("error", now)
        report["error"] = livecheck.redact(str(e))
        return livecheck.save(conn, report)

    if not app.get("client_id") or not app.get("client_secret"):
        report = _base_report("not_configured", now)
        report["account"] = None
        report["next_steps"] = setup_steps()
        report["blocked"].insert(0, livecheck.all_blocked("no LinkedIn app saved; the offline demo is unaffected"))
        return livecheck.save(conn, report)
    if not app.get("access_token"):
        report = _base_report("needs_sign_in", now)
        report["account"] = None
        report["next_steps"] = [f"Run `{CLI} connect` and sign in on LinkedIn's own page."]
        return livecheck.save(conn, report)

    client = LinkedInClient(endpoints)
    report = _base_report("ok", now)
    try:
        info = client.introspect(app["access_token"], app["client_id"], app["client_secret"])
    except LinkedInError as e:
        report["status"] = "error"
        report["error"] = str(e)
        return livecheck.save(conn, report)

    token_status = info.get("status") or ("active" if info.get("active") else "inactive")
    granted = livecheck.scopes(info.get("scope")) or app.get("granted_scopes", [])
    expires_at = livecheck.iso(info["expires_at"]) if info.get("expires_at") else app.get("token_expires_at")
    report["token"] = {
        "status": token_status,
        "auth_type": info.get("auth_type"),
        "expires_at": expires_at,
        "expires_local": timeutil.utc_to_local(expires_at) if expires_at else None,
        "days_left": livecheck.days_left(expires_at, now),
        "source": "LinkedIn token introspection",
    }
    report["scopes"] = {
        "granted": granted,
        "requested_at_sign_in": app.get("requested_scopes", []),
        "needed_for_identity": list(IDENTITY_SCOPES),
        "needed_for_posting": [POSTING_SCOPE],
    }

    if not info.get("active"):
        report["status"] = "needs_sign_in"
        report["account"] = None
        report["next_steps"] = [f"The token is {token_status}. Run `{CLI} connect` to sign in again."]
        report["blocked"].insert(0, livecheck.all_blocked(f"token {token_status}; drafts and the local queue are kept"))
        return livecheck.save(conn, report)

    try:
        me = client.userinfo(app["access_token"])
    except LinkedInError as e:
        report["status"] = "error"
        report["error"] = str(e)
        return livecheck.save(conn, report)

    sub = me.get("sub")
    report["account"] = {
        "account_ref": f"linkedin:{sub}" if sub else None,
        "kind": "member",
        "name": me.get("name"),
        "locale": me.get("locale"),
        "person_urn": f"urn:li:person:{sub}" if sub else None,
        "person_urn_note": "taken from the OpenID 'sub'; confirmed by the first approved post in step 8",
        "source": "GET /v2/userinfo",
    }
    report["warnings"] = []
    if report["token"]["days_left"] is not None and report["token"]["days_left"] <= RENEW_WARNING_DAYS:
        report["warnings"].append(f"token expires within a week: run `{CLI} connect` again")

    can_post = POSTING_SCOPE in granted
    report["supported_documented"] = [
        dict(f, status="documented for w_member_social; untested on this account") for f in POSTING_FORMATS
    ] if can_post else []
    if not can_post:
        report["blocked"].insert(0, {
            "feature": "posting (" + ", ".join(f["format"] for f in POSTING_FORMATS) + ")",
            "reason": "this token has no w_member_social, so it cannot post. That is the default for step 7. "
                      f"Step 8 signs in again with `{CLI} connect --with-posting-scope` after the app has "
                      "the 'Share on LinkedIn' product.",
            "formats_documented": POSTING_FORMATS,
        })
    return livecheck.save(conn, report)


def latest(conn) -> dict | None:
    return livecheck.latest(conn, PLATFORM)


def summary_lines(report: dict) -> list:
    """Short human-readable view of a report (no secrets are in the report to begin with)."""
    lines = [f"LinkedIn check: {report['status']}  ({report['checked_at_local']})", report["label"]]
    if report.get("account"):
        a = report["account"]
        lines.append(f"Account: {a['name']} ({a['person_urn']})")
    if report.get("token"):
        t = report["token"]
        lines.append(f"Token: {t['status']}, expires {t['expires_local']} ({t['days_left']} days left)")
    if report.get("scopes"):
        lines.append("Scopes granted: " + (", ".join(report["scopes"]["granted"]) or "none"))
    lines.append(f"Posts API version: {report['version']['posts_api']}")
    return lines + livecheck.summary_tail(report, "none listed by LinkedIn for these products")
