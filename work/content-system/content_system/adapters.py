"""Fake adapters, one per account and format, with the handoff's six methods:
capabilities(), validate(), preview(), submit(), lookup(), metrics().

They stand in for the real tools picked in reports/Handoff repo choices.md (LinkedIn MCP,
Instagram MCP, youtubeuploader). Nothing here touches the network.
"""

import sqlite3
import threading
import time
from pathlib import Path

from .db import jdump, sha256_text, utcnow
from .vault import SECRETS_FILE, Vault

REMOTE_DB = "fake_remote.sqlite"
_REMOTE_LOCK = threading.Lock()


class ProviderTimeout(Exception):
    """The provider may have accepted the request, but no response arrived."""


class ProviderRejected(Exception):
    """The provider definitely refused the request."""


class PermissionDenied(Exception):
    """The account's token no longer allows writes."""


class FakeRemote:
    """Stands in for the three platforms' servers.

    It lives in its own file, so restoring the content database never rewinds what the
    'platforms' already hold. Like real platforms it does NOT de-duplicate: two submits make two
    posts, so the tests can see any double delivery.
    """

    def __init__(self, path):
        self.path = Path(path)
        conn = self._open()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS posts (n INTEGER PRIMARY KEY AUTOINCREMENT, remote_id TEXT NOT NULL,
                    adapter TEXT NOT NULL, account_id TEXT NOT NULL, key TEXT NOT NULL, payload_digest TEXT NOT NULL,
                    at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS calls (n INTEGER PRIMARY KEY AUTOINCREMENT, adapter TEXT NOT NULL,
                    op TEXT NOT NULL, key TEXT, at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS faults (adapter TEXT PRIMARY KEY, kind TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS revoked (account_id TEXT PRIMARY KEY);
                """
            )
        finally:
            conn.close()

    def _open(self):
        conn = sqlite3.connect(str(self.path), timeout=15, isolation_level=None)
        conn.row_factory = sqlite3.Row
        return conn

    def _run(self, sql, params=(), fetch=None):
        conn = self._open()
        try:
            cur = conn.execute(sql, params)
            if fetch == "one":
                return cur.fetchone()
            if fetch == "all":
                return cur.fetchall()
            return cur.rowcount
        finally:
            conn.close()

    # Test controls
    def set_fault(self, adapter, kind):
        if kind is None:
            self._run("DELETE FROM faults WHERE adapter=?", (adapter,))
        else:
            self._run("INSERT OR REPLACE INTO faults VALUES (?,?)", (adapter, kind))

    def fault(self, adapter):
        row = self._run("SELECT kind FROM faults WHERE adapter=?", (adapter,), "one")
        return row["kind"] if row else None

    def revoke(self, account_id):
        self._run("INSERT OR IGNORE INTO revoked VALUES (?)", (account_id,))

    def grant(self, account_id):
        self._run("DELETE FROM revoked WHERE account_id=?", (account_id,))

    def is_revoked(self, account_id) -> bool:
        return self._run("SELECT 1 FROM revoked WHERE account_id=?", (account_id,), "one") is not None

    # What the 'platform' records
    def record_call(self, adapter, op, key):
        self._run("INSERT INTO calls (adapter, op, key, at) VALUES (?,?,?,?)", (adapter, op, key, utcnow()))

    def count_calls(self, op="submit", adapter=None, key=None) -> int:
        sql, params = "SELECT COUNT(*) FROM calls WHERE op=?", [op]
        if adapter:
            sql += " AND adapter=?"
            params.append(adapter)
        if key:
            sql += " AND key=?"
            params.append(key)
        return self._run(sql, params, "one")[0]

    def accept(self, adapter, account_id, key, payload_digest) -> str:
        with _REMOTE_LOCK:
            n = self._run("SELECT COUNT(*) FROM posts WHERE adapter=?", (adapter,), "one")[0] + 1
            remote_id = f"SIMULATED-{adapter.replace('fake-', '')}-{n:04d}"
            self._run(
                "INSERT INTO posts (remote_id, adapter, account_id, key, payload_digest, at) VALUES (?,?,?,?,?,?)",
                (remote_id, adapter, account_id, key, payload_digest, utcnow()),
            )
            return remote_id

    def find(self, key):
        row = self._run("SELECT remote_id FROM posts WHERE key=? ORDER BY n LIMIT 1", (key,), "one")
        return row["remote_id"] if row else None

    def count_posts(self, key=None) -> int:
        if key:
            return self._run("SELECT COUNT(*) FROM posts WHERE key=?", (key,), "one")[0]
        return self._run("SELECT COUNT(*) FROM posts", (), "one")[0]


class FakeAdapter:
    name = "fake"
    platform = ""
    write_scope = ""
    latency_s = 0.05
    CAPS: dict = {}

    def __init__(self, remote: FakeRemote, vault: Vault):
        self.remote = remote
        self.vault = vault

    def capabilities(self) -> dict:
        caps = dict(self.CAPS)
        caps.setdefault("lookup", "authoritative (simulated)")
        caps.setdefault("fees", "none (simulated)")
        caps["simulated"] = True
        return caps

    def check_permission(self, account_id):
        token = self.vault.get(account_id)
        if not token:
            return False, "no access token stored for this account"
        if self.remote.is_revoked(account_id):
            # Some real APIs echo the token back in errors; the worker must never log it.
            return False, f"provider says token {token} no longer has the {self.write_scope} scope (revoked)"
        return True, "ok"

    def validate(self, pkg) -> list:
        return []

    def render(self, pkg) -> str:
        return ""

    def preview(self, pkg) -> dict:
        return {
            "label": "PREVIEW (demo): not published",
            "adapter": self.name,
            "account": pkg["identity"],
            "visibility": pkg["visibility"],
            "due_utc": pkg["due_utc"],
            "rendered": self.render(pkg),
            "issues": self.validate(pkg),
        }

    def submit(self, pkg, key) -> str:
        self.remote.record_call(self.name, "submit", key)
        time.sleep(self.latency_s)
        account_id = pkg["identity"]["account_id"]
        if self.remote.is_revoked(account_id):
            raise PermissionDenied(f"401 Unauthorized: token {self.vault.get(account_id)} lacks {self.write_scope}")
        fault = self.remote.fault(self.name)
        if fault == "reject":
            raise ProviderRejected("fake provider returned HTTP 500 (simulated failure)")
        remote_id = self.remote.accept(self.name, account_id, key, sha256_text(jdump(pkg["copy"])))
        if fault == "timeout_after_accept":
            raise ProviderTimeout("connection dropped after the fake provider accepted the post")
        return remote_id

    def lookup(self, key):
        """Real platforms have no lookup by our key; real adapters would search recent posts."""
        self.remote.record_call(self.name, "lookup", key)
        return self.remote.find(key)

    def metrics(self, remote_id) -> list:
        return [
            {
                "remote_id": remote_id,
                "metric": "impressions",
                "value": None,
                "unavailable_reason": "fake adapter: no analytics access in the offline demo",
            }
        ]


def _video(pkg):
    videos = [m for m in pkg["media"] if m.get("media_type", "").startswith("video/")]
    return videos[0] if len(videos) == 1 else None


class FakeLinkedIn(FakeAdapter):
    name = "fake-linkedin"
    platform = "linkedin"
    write_scope = "w_member_social"
    CAPS = {
        "version": "demo-0; stands in for anubisalpha/linkedin-mcp (pin a commit before live use)",
        "formats": ["text_post"],
        "features": ["text", "single_image"],
        "manual_only": ["document_carousel", "poll", "newsletter"],
        "max_chars": 3000,
        "identities": ["member"],
        "scopes_needed": ["openid", "profile", "email", "w_member_social"],
    }

    def render(self, pkg) -> str:
        c = pkg["copy"]
        return "\n\n".join([c["opening"], *c["body"], c["closing_question"]])

    def validate(self, pkg) -> list:
        issues = []
        if pkg["identity"].get("kind") != "member":
            issues.append("personal posting only: the route must be a member profile")
        if len(self.render(pkg)) > self.CAPS["max_chars"]:
            issues.append(f"post is longer than {self.CAPS['max_chars']} characters")
        return issues


class FakeInstagram(FakeAdapter):
    name = "fake-instagram"
    platform = "instagram"
    write_scope = "instagram_content_publish"
    CAPS = {
        "version": "demo-0; reads via OraCool/instagram-mcp, writes only through this adapter",
        "formats": ["reel"],
        "features": ["reel_video", "caption", "cover"],
        "manual_only": ["trending_audio", "music_library", "collab_invite"],
        "media": "one 9:16 video, 3 to 90 s in this demo",
        "caption_max_chars": 2200,
    }

    def render(self, pkg) -> str:
        c = pkg["copy"]
        shots = "\n".join(f"Shot {s['n']} (~{s['est_seconds']} s): {s['subtitle']}" for s in c["shots"])
        return f"{c['cover_line']}\n\n{shots}\n\nCaption: {c['caption']}"

    def validate(self, pkg) -> list:
        issues = []
        video = _video(pkg)
        if video is None:
            return ["a reel needs exactly one video file"]
        if (video.get("width"), video.get("height")) != (1080, 1920):
            issues.append("reel video must be 1080x1920 (9:16)")
        if not 3 <= (video.get("duration_s") or 0) <= 90:
            issues.append("reel must be 3 to 90 seconds in this demo")
        if len(pkg["copy"].get("caption", "")) > self.CAPS["caption_max_chars"]:
            issues.append("caption is longer than 2,200 characters")
        return issues


class FakeYouTube(FakeAdapter):
    name = "fake-youtube"
    platform = "youtube"
    write_scope = "youtube.upload"
    CAPS = {
        "version": "demo-0; stands in for porjo/youtubeuploader (pin a release before live use)",
        "formats": ["video"],
        "features": ["upload", "title", "description", "privacy_status"],
        "manual_only": ["end_screens", "cards", "community_post"],
        "title_max_chars": 100,
    }

    def render(self, pkg) -> str:
        c = pkg["copy"]
        chapters = "\n".join(f"[{ch['timestamp'] or '--:--'}] {ch['title']}" for ch in c["chapters"])
        return f"{c['title_options'][0]}\n\n{c['description']}\n\nChapters:\n{chapters}"

    def validate(self, pkg) -> list:
        issues = []
        if _video(pkg) is None:
            issues.append("an upload needs exactly one video file")
        if len(pkg["copy"]["title_options"][0]) > self.CAPS["title_max_chars"]:
            issues.append("title is longer than 100 characters")
        if pkg["visibility"] not in ("public", "unlisted", "private"):
            issues.append("visibility must be public, unlisted or private")
        return issues


ADAPTER_CLASSES = (FakeLinkedIn, FakeInstagram, FakeYouTube)


def make_adapters(data_dir) -> dict:
    data_dir = Path(data_dir)
    remote = FakeRemote(data_dir / REMOTE_DB)
    vault = Vault(data_dir / SECRETS_FILE)
    return {cls.name: cls(remote, vault) for cls in ADAPTER_CLASSES}
