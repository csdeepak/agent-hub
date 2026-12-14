"""The Reviewer's actions: preview, approve, edit, reject, defer, change route, withdraw a source.

An approval binds the exact package: copy, media checksums, account identity, visibility and time.
Every edit makes a new revision and invalidates earlier approvals for that variant.
"""

import json

from . import timeutil, verifier
from .adapters import make_adapters
from .db import jdump, log_event, sha256_file, sha256_text, tx, utcnow


class ReviewError(Exception):
    pass


class NeedsPreview(ReviewError):
    pass


def current_variant(conn, variant_id):
    row = conn.execute(
        "SELECT v.*, s.state, s.note FROM variant_state s JOIN variants v "
        "ON v.variant_id=s.variant_id AND v.revision=s.current_revision WHERE s.variant_id=%s",
        (variant_id,),
    ).fetchone()
    if row is None:
        raise ReviewError(f"unknown variant {variant_id}")
    return row


def variant_revision(conn, variant_id, revision):
    return conn.execute(
        "SELECT * FROM variants WHERE variant_id=%s AND revision=%s", (variant_id, revision)
    ).fetchone()


def build_package(conn, vrow) -> dict:
    account = conn.execute("SELECT * FROM accounts WHERE account_id=%s", (vrow["account_id"],)).fetchone()
    media = []
    for asset_id in json.loads(vrow["asset_ids"]):
        a = conn.execute("SELECT * FROM assets WHERE asset_id=%s", (asset_id,)).fetchone()
        media.append({
            "asset_id": asset_id,
            "path": a["path"] if a else None,
            "checksum": sha256_file(a["path"]) if a else None,
            "registered_checksum": a["checksum"] if a else None,
            "media_type": a["media_type"] if a else "",
            "width": a["width"] if a else None,
            "height": a["height"] if a else None,
            "duration_s": a["duration_s"] if a else None,
            "rights": a["rights"] if a else "unknown",
            "placeholder": bool(a["placeholder"]) if a else False,
        })
    identity = {
        "account_id": vrow["account_id"],
        "platform": account["platform"] if account else None,
        "kind": account["kind"] if account else None,
        "display_name": account["display_name"] if account else None,
    }
    return {
        "variant_id": vrow["variant_id"],
        "revision": vrow["revision"],
        "platform": vrow["platform"],
        "format": vrow["format"],
        "copy": json.loads(vrow["copy"]),
        "media": media,
        "identity": identity,
        "visibility": vrow["visibility"],
        "due_utc": vrow["due_utc"],
        "adapter": account["adapter"] if account else None,
    }


def package_digest(pkg) -> str:
    core = {k: pkg[k] for k in ("variant_id", "revision", "platform", "format", "copy", "identity",
                                "visibility", "due_utc")}
    core["media"] = sorted([m["asset_id"], m["checksum"]] for m in pkg["media"])
    return sha256_text(jdump(core))


def _latest_preview(conn, variant_id, revision):
    return conn.execute(
        "SELECT * FROM previews WHERE variant_id=%s AND revision=%s ORDER BY preview_id DESC LIMIT 1",
        (variant_id, revision),
    ).fetchone()


def preview(conn, data_dir, variant_id, actor="reviewer") -> dict:
    """Render the exact package and re-hash its media files. Approval needs a preview of this digest."""
    v = current_variant(conn, variant_id)
    pkg = build_package(conn, v)
    missing = [m["asset_id"] for m in pkg["media"] if m["checksum"] is None]
    if missing:
        raise ReviewError(f"missing media files: {', '.join(missing)}")
    rendered = make_adapters(data_dir)[pkg["adapter"]].preview(pkg)
    digest = package_digest(pkg)
    with tx(conn):
        for m in pkg["media"]:
            if m["checksum"] != m["registered_checksum"]:
                conn.execute("UPDATE assets SET checksum=%s, registered_at=%s WHERE asset_id=%s",
                             (m["checksum"], utcnow(), m["asset_id"]))
        conn.execute(
            "INSERT INTO previews (variant_id, revision, digest, rendered, created_by, created_at) VALUES (%s,%s,%s,%s,%s,%s)",
            (variant_id, v["revision"], digest, jdump(rendered), actor, utcnow()),
        )
        log_event(conn, actor, "preview", {"variant_id": variant_id, "revision": v["revision"], "digest": digest})
    return {"digest": digest, "preview": rendered}


def _enqueue(conn, approval_id) -> str:
    a = conn.execute("SELECT * FROM approvals WHERE approval_id=%s", (approval_id,)).fetchone()
    if a is None or a["status"] != "valid":
        raise ReviewError("only a valid approval can be queued")
    account = conn.execute("SELECT * FROM accounts WHERE account_id=%s", (a["account_id"],)).fetchone()
    key = sha256_text(f"{approval_id}|{a['account_id']}|{account['adapter']}")[:32]
    delivery_id = "dlv-" + key[:12]
    now = utcnow()
    conn.execute(
        "INSERT INTO deliveries (delivery_id, approval_id, adapter, account_id, key, state, created_at,"
        " updated_at) VALUES (%s,%s,%s,%s,%s,'queued',%s,%s) ON CONFLICT DO NOTHING",
        (delivery_id, approval_id, account["adapter"], a["account_id"], key, now, now),
    )
    return delivery_id


def enqueue(conn, approval_id) -> str:
    """Queue the simulated delivery. Asking twice returns the same job (unique key)."""
    with tx(conn):
        return _enqueue(conn, approval_id)


def approve(conn, data_dir, variant_id, approver) -> str:
    v = current_variant(conn, variant_id)
    if v["state"] not in ("needs_review", "deferred", "approved"):
        raise ReviewError(f"cannot approve {variant_id}: it is '{v['state']}'" + (f" ({v['note']})" if v["note"] else ""))
    check = json.loads(v["verification"])
    if check.get("blocking"):
        raise ReviewError("the verifier blocked this revision: " + "; ".join(i["message"] for i in check["blocking"]))
    pkg = build_package(conn, v)
    if any(m["checksum"] is None for m in pkg["media"]):
        raise ReviewError("a media file is missing")
    digest = package_digest(pkg)
    last = _latest_preview(conn, variant_id, v["revision"])
    if last is None or last["digest"] != digest:
        raise NeedsPreview(
            "the exact post (copy, media checksums, account, visibility or time) differs from the last preview; "
            "preview it again before approving"
        )
    approval_id = "apr-" + sha256_text(f"{variant_id}|{v['revision']}|{digest}")[:16]
    with tx(conn):
        existing = conn.execute("SELECT * FROM approvals WHERE approval_id=%s", (approval_id,)).fetchone()
        if existing is not None and existing["status"] != "valid":
            raise ReviewError(f"this exact version was invalidated ({existing['invalidated_reason']}); edit it to make a new revision")
        if existing is None:
            conn.execute(
                "INSERT INTO approvals (approval_id, variant_id, revision, digest, account_id, visibility, due_utc,"
                " approver, approved_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                (approval_id, variant_id, v["revision"], digest, v["account_id"], v["visibility"], v["due_utc"],
                 approver, utcnow()),
            )
        conn.execute("UPDATE variant_state SET state='approved', note=NULL, updated_at=%s WHERE variant_id=%s",
                     (utcnow(), variant_id))
        delivery_id = _enqueue(conn, approval_id)
        log_event(conn, approver, "approve", {
            "variant_id": variant_id, "revision": v["revision"], "digest": digest, "account_id": v["account_id"],
            "visibility": v["visibility"], "due_utc": v["due_utc"], "delivery_id": delivery_id,
        })
    return approval_id


def _invalidate(conn, variant_id, reason) -> int:
    rows = conn.execute("SELECT approval_id FROM approvals WHERE variant_id=%s AND status='valid'", (variant_id,)).fetchall()
    for r in rows:
        conn.execute("UPDATE approvals SET status='invalidated', invalidated_reason=%s, invalidated_at=%s WHERE approval_id=%s",
                     (reason, utcnow(), r["approval_id"]))
        # Cancel the pending (local) schedule before anything replaces it.
        conn.execute("UPDATE deliveries SET state='stopped', last_error=%s, updated_at=%s "
                     "WHERE approval_id=%s AND state IN ('queued', 'claimed', 'paused', 'failed', 'blocked')",
                     (f"stopped: {reason}", utcnow(), r["approval_id"]))
    return len(rows)


def _revise(conn, v, author, reason, **changes) -> int:
    revision = v["revision"] + 1
    fields = {k: v[k] for k in ("brief_id", "platform", "format", "account_id", "visibility", "due_utc", "copy",
                                "asset_ids", "claim_ids")}
    fields.update({k: val for k, val in changes.items() if val is not None})
    with tx(conn):
        conn.execute(
            "INSERT INTO variants (variant_id, revision, brief_id, platform, format, account_id, visibility, due_utc,"
            " copy, asset_ids, claim_ids, author, reason, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (v["variant_id"], revision, fields["brief_id"], fields["platform"], fields["format"], fields["account_id"],
             fields["visibility"], fields["due_utc"], fields["copy"], fields["asset_ids"], fields["claim_ids"],
             author, reason, utcnow()),
        )
        new = variant_revision(conn, v["variant_id"], revision)
        result = verifier.verify(conn, new)
        conn.execute("UPDATE variants SET verification=%s WHERE variant_id=%s AND revision=%s",
                     (jdump(result), v["variant_id"], revision))
        _invalidate(conn, v["variant_id"], f"revision {revision} replaced revision {v['revision']} ({reason})")
        state, note = ("blocked", "verifier blocked this revision") if result["blocking"] else ("needs_review", reason)
        conn.execute("UPDATE variant_state SET current_revision=%s, state=%s, note=%s, updated_at=%s WHERE variant_id=%s",
                     (revision, state, note, utcnow(), v["variant_id"]))
        log_event(conn, author, "revise", {"variant_id": v["variant_id"], "revision": revision, "reason": reason,
                                           "blocking": len(result["blocking"])})
    return revision


def edit(conn, variant_id, changes: dict, editor) -> int:
    v = current_variant(conn, variant_id)
    copy = json.loads(v["copy"])
    copy.update(changes)
    return _revise(conn, v, editor, f"edited by {editor}", copy=jdump(copy))


def set_route(conn, variant_id, editor, account_id=None, visibility=None, due_local=None) -> int:
    v = current_variant(conn, variant_id)
    due_utc = timeutil.local_to_utc(due_local) if due_local else None
    return _revise(conn, v, editor, f"route changed by {editor}", account_id=account_id, visibility=visibility,
                   due_utc=due_utc)


def reject(conn, variant_id, reviewer, reason="rejected in review") -> None:
    current_variant(conn, variant_id)
    with tx(conn):
        _invalidate(conn, variant_id, f"rejected by {reviewer}")
        conn.execute("UPDATE variant_state SET state='rejected', note=%s, updated_at=%s WHERE variant_id=%s",
                     (reason, utcnow(), variant_id))
        log_event(conn, reviewer, "reject", {"variant_id": variant_id, "reason": reason})


def defer(conn, variant_id, reviewer, reason="deferred in review") -> None:
    current_variant(conn, variant_id)
    with tx(conn):
        _invalidate(conn, variant_id, f"deferred by {reviewer}")
        conn.execute("UPDATE variant_state SET state='deferred', note=%s, updated_at=%s WHERE variant_id=%s",
                     (reason, utcnow(), variant_id))
        log_event(conn, reviewer, "defer", {"variant_id": variant_id, "reason": reason})


def _add_flag(conn, delivery_id, flag) -> None:
    row = conn.execute("SELECT flags FROM deliveries WHERE delivery_id=%s", (delivery_id,)).fetchone()
    flags = json.loads(row["flags"])
    if flag not in flags:
        flags.append(flag)
        conn.execute("UPDATE deliveries SET flags=%s, updated_at=%s WHERE delivery_id=%s", (jdump(flags), utcnow(), delivery_id))


def withdraw_source(conn, source_id, reason, actor) -> dict:
    """Withdraw a source: flag what already went out, stop what has not, and send drafts back for correction."""
    with tx(conn):
        if conn.execute("SELECT 1 FROM sources WHERE source_id=%s", (source_id,)).fetchone() is None:
            raise ReviewError(f"unknown source {source_id}")
        conn.execute("UPDATE sources SET status='withdrawn', status_reason=%s WHERE source_id=%s", (reason, source_id))
        claim_ids = {r["claim_id"] for r in conn.execute("SELECT claim_id FROM claims WHERE source_id=%s", (source_id,))}
        conn.execute("UPDATE claims SET status='withdrawn' WHERE source_id=%s", (source_id,))

        flagged, stopped = [], []
        for d in conn.execute(
            "SELECT d.delivery_id, d.state, a.variant_id, a.revision FROM deliveries d "
            "JOIN approvals a ON a.approval_id=d.approval_id"
        ).fetchall():
            rev = variant_revision(conn, d["variant_id"], d["revision"])
            if not claim_ids & set(json.loads(rev["claim_ids"])):
                continue
            if d["state"] in ("succeeded", "unknown", "manual_export"):
                _add_flag(conn, d["delivery_id"], "correction_needed")
                flagged.append(d["delivery_id"])
            elif d["state"] != "stopped":
                conn.execute("UPDATE deliveries SET state='stopped', last_error=%s, updated_at=%s WHERE delivery_id=%s",
                             (f"stopped: source {source_id} withdrawn ({reason})", utcnow(), d["delivery_id"]))
                stopped.append(d["delivery_id"])

        affected = []
        for s in conn.execute("SELECT * FROM variant_state").fetchall():
            rev = variant_revision(conn, s["variant_id"], s["current_revision"])
            if claim_ids & set(json.loads(rev["claim_ids"])):
                _invalidate(conn, s["variant_id"], f"source {source_id} withdrawn")
                conn.execute("UPDATE variant_state SET state='needs_correction', note=%s, updated_at=%s WHERE variant_id=%s",
                             (f"source {source_id} withdrawn: {reason}", utcnow(), s["variant_id"]))
                affected.append(s["variant_id"])
        for b in conn.execute("SELECT brief_id, claim_ids FROM briefs").fetchall():
            if claim_ids & set(json.loads(b["claim_ids"])):
                conn.execute("UPDATE briefs SET status='needs_review' WHERE brief_id=%s", (b["brief_id"],))
        summary = {"source_id": source_id, "claims": sorted(claim_ids), "variants": affected,
                   "flagged_published": flagged, "stopped": stopped}
        log_event(conn, actor, "withdraw_source", summary)
    return summary
