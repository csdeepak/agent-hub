"""Demo setup, the scripted review (handoff step 6), the capability report and the review-screen state."""

import json
from pathlib import Path

from . import DEMO_LABEL, fixtures, pipeline, review, timeutil
from .adapters import REMOTE_DB, FakeRemote, make_adapters
from .db import connect, jdump, log_event, migrate, reset_schema, sha256_file, tx, utcnow
from .vault import SECRETS_FILE, Vault
from .worker import RECEIPT_LABEL, Worker

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = ROOT / "data"
# Simulated clock for the demo: by 15 Dec 2026 05:30 IST every demo post is due.
SIMULATED_NOW = "2026-12-15T00:00:00Z"
REVIEWER = "reviewer (demo)"
PLATFORM_ORDER = {"linkedin": 0, "instagram": 1, "youtube": 2}
# Files the demo keeps beside the database: the fake platforms, fake tokens, media and exports.
DEMO_FILES = [REMOTE_DB, SECRETS_FILE]


def _clear(data_dir: Path) -> None:
    """Remove only files this demo created in its own data folder."""
    for name in DEMO_FILES:
        p = data_dir / name
        if p.exists():
            p.unlink()
    for sub in ("media", "exports"):
        folder = data_dir / sub
        if folder.is_dir():
            for f in sorted(folder.rglob("*"), reverse=True):
                f.unlink() if f.is_file() else f.rmdir()
            folder.rmdir()


def add_account(conn, account: dict) -> None:
    conn.execute(
        "INSERT INTO accounts (account_id, platform, kind, display_name, adapter) VALUES (%s,%s,%s,%s,%s)"
        " ON CONFLICT DO NOTHING",
        (account["account_id"], account["platform"], account["kind"], account["display_name"], account["adapter"]))


def seed(conn, data_dir: Path) -> None:
    media_dir = data_dir / "media"
    media_dir.mkdir(parents=True, exist_ok=True)
    with tx(conn):
        for account in fixtures.ACCOUNTS:
            add_account(conn, account)
        style = fixtures.STYLE_PROFILE_V1
        conn.execute("INSERT INTO style_profiles VALUES (%s,%s,%s,1) ON CONFLICT DO NOTHING", (style["style_version"], jdump(style), utcnow()))
        for m in fixtures.SAMPLE_MEDIA:
            path = media_dir / m["filename"]
            path.write_bytes(m["content"])
            conn.execute(
                "INSERT INTO assets (asset_id, path, media_type, checksum, rights, alt_text, width, height,"
                " duration_s, placeholder, registered_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,1,%s) ON CONFLICT DO NOTHING",
                (m["asset_id"], str(path), m["media_type"], sha256_file(path), m["rights"], m["alt_text"], m["width"],
                 m["height"], m["duration_s"], utcnow()))
        log_event(conn, "setup", "seeded", {"accounts": [a["account_id"] for a in fixtures.ACCOUNTS]})
    Vault(data_dir / SECRETS_FILE).seed_demo([a["account_id"] for a in fixtures.ACCOUNTS])
    FakeRemote(data_dir / REMOTE_DB)


def setup(data_dir=DEFAULT_DATA_DIR, fresh=False, extra_sources=None, database=None):
    """Create (or reopen) the demo: schema, fake accounts, sample media, then the three drafts.

    database defaults to the one named in postgres.env; fresh=True empties it and the data folder."""
    data_dir = Path(data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    conn = connect(database)
    if fresh:
        reset_schema(conn)
        _clear(data_dir)
    migrate(conn)
    if conn.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 0:
        seed(conn, data_dir)
    if conn.execute("SELECT COUNT(*) FROM variant_state").fetchone()[0] == 0:
        inputs = pipeline.default_inputs()
        inputs["sources"] = inputs["sources"] + list(extra_sources or [])
        pipeline.run_pipeline(conn, inputs)
    return conn


def run_step6(conn, data_dir) -> dict:
    """Handoff step 6: approve LinkedIn, edit Instagram, reject YouTube, restart the worker, then
    request the LinkedIn delivery a second time. Expect exactly one fake receipt."""
    data_dir = Path(data_dir)
    review.preview(conn, data_dir, "linkedin-post", REVIEWER)
    approval_id = review.approve(conn, data_dir, "linkedin-post", REVIEWER)
    review.edit(conn, "instagram-reel", {"cover_line": "No specialist fits? Fall back."}, REVIEWER)
    review.reject(conn, "youtube-outline", REVIEWER, "rejected in the step 6 demo")

    first = Worker(conn, data_dir, "worker-1").run_once(now=SIMULATED_NOW)

    # Restart: a new worker with its own connection, then a duplicate LinkedIn delivery request.
    conn2 = connect(conn.info.dbname)
    try:
        restarted = Worker(conn2, data_dir, "worker-2")
        restarted.recover_stale()
        review.approve(conn2, data_dir, "linkedin-post", REVIEWER)  # same exact version: same approval
        review.enqueue(conn2, approval_id)                          # same key: same job
        second = restarted.run_once(now=SIMULATED_NOW)
    finally:
        conn2.close()

    states = {r["variant_id"]: r["state"] for r in conn.execute("SELECT variant_id, state FROM variant_state")}
    return {
        "label": DEMO_LABEL,
        "receipts": conn.execute("SELECT COUNT(*) FROM receipts").fetchone()[0],
        "linkedin_deliveries": conn.execute(
            "SELECT COUNT(*) FROM deliveries WHERE account_id='demo-li-member'").fetchone()[0],
        "fake_provider_submits": FakeRemote(data_dir / REMOTE_DB).count_calls("submit"),
        "variant_states": states,
        "first_worker_run": first,
        "after_restart_run": second,
    }


def capability_report(conn, data_dir) -> dict:
    """Supported (simulated), manual and blocked capabilities, per account."""
    from . import livecheck

    adapters = make_adapters(data_dir)
    live = {platform: module.latest(conn) for platform, module in livecheck.providers().items()}
    report = {"label": DEMO_LABEL, "accounts": [], "live_checks": live}
    for acct in conn.execute("SELECT * FROM accounts ORDER BY account_id"):
        caps = adapters[acct["adapter"]].capabilities()
        report["accounts"].append({
            "account": acct["display_name"],
            "adapter": acct["adapter"],
            "version": caps.get("version"),
            "supported_simulated": caps.get("formats", []) + caps.get("features", []),
            "manual": caps.get("manual_only", []),
            "blocked": [
                "live writes: no credentials and none will be entered during setup",
                (f"read-only provider check (step 7): see live_checks.{acct['platform']}"
                 if acct["platform"] in live else "read-only provider check (step 7): none for this platform"),
                "analytics: no account access",
            ],
            "writes_paused": bool(acct["writes_paused"]),
            "fees": caps.get("fees"),
        })
    return report


def ui_state(conn, data_dir) -> dict:
    data_dir = Path(data_dir)
    adapters = make_adapters(data_dir)
    variants = []
    for s in conn.execute("SELECT variant_id FROM variant_state").fetchall():
        v = review.current_variant(conn, s["variant_id"])
        pkg = review.build_package(conn, v)
        digest = review.package_digest(pkg)
        last = conn.execute("SELECT * FROM previews WHERE variant_id=%s AND revision=%s ORDER BY preview_id DESC LIMIT 1",
                            (v["variant_id"], v["revision"])).fetchone()
        approval = conn.execute("SELECT * FROM approvals WHERE variant_id=%s ORDER BY approved_at DESC, approval_id DESC LIMIT 1",
                                (v["variant_id"],)).fetchone()
        variants.append({
            "variant_id": v["variant_id"], "platform": v["platform"], "format": v["format"],
            "revision": v["revision"], "state": v["state"], "note": v["note"],
            "copy": json.loads(v["copy"]), "verification": json.loads(v["verification"]),
            "account": pkg["identity"], "visibility": v["visibility"],
            "due_utc": v["due_utc"], "due_local": timeutil.utc_to_local(v["due_utc"]),
            "digest": digest,
            "preview": {"digest": last["digest"], "current": last["digest"] == digest} if last else None,
            "approval": dict(approval) if approval else None,
            "media": [{"asset_id": m["asset_id"], "checksum": (m["checksum"] or "missing")[:12],
                       "placeholder": m["placeholder"], "size": f"{m['width']}x{m['height']}",
                       "duration_s": m["duration_s"]} for m in pkg["media"]],
            "adapter_issues": adapters[pkg["adapter"]].validate(pkg),
        })
    variants.sort(key=lambda x: PLATFORM_ORDER[x["platform"]])
    deliveries = [dict(r) for r in conn.execute(
        "SELECT d.*, a.variant_id, a.revision FROM deliveries d JOIN approvals a ON a.approval_id=d.approval_id "
        "ORDER BY d.created_at")]
    for d in deliveries:
        d["flags"] = json.loads(d["flags"])
    remote = FakeRemote(data_dir / REMOTE_DB)
    return {
        "label": DEMO_LABEL,
        "receipt_label": RECEIPT_LABEL,
        "simulated_clock": SIMULATED_NOW,
        "variants": variants,
        "sources": [dict(r) for r in conn.execute("SELECT source_id, location, excerpt, rights, status, status_reason, "
                                                  "flags, fictional, benchmark_run FROM sources")],
        "traces": [dict(r) for r in conn.execute("SELECT * FROM traces ORDER BY trace_id")],
        "deliveries": deliveries,
        "receipts": [dict(r) for r in conn.execute("SELECT * FROM receipts ORDER BY receipt_id")],
        "fake_provider": {"submits": remote.count_calls("submit"), "lookups": remote.count_calls("lookup"),
                          "posts": remote.count_posts()},
        "capabilities": capability_report(conn, data_dir),
        "events": [dict(r) for r in conn.execute("SELECT * FROM events ORDER BY event_id DESC LIMIT 30")],
    }
