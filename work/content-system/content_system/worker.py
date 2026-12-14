"""The Publisher (simulated): claims each approved job once, rechecks the exact approved package,
then calls the account's own adapter. Never switches adapters, never retries an unknown outcome
without a lookup, and keeps tokens out of logs."""

import datetime as dt
import json
import uuid
from pathlib import Path

from . import review
from .adapters import PermissionDenied, ProviderRejected, ProviderTimeout, make_adapters
from .db import jdump, log_event, tx, utcnow
from .timeutil import UTC_FORMAT, parse_utc
from .vault import get_logger, redact

RECEIPT_LABEL = "SIMULATED receipt from a fake account: nothing was published"
log = get_logger()


def _record_success(conn, delivery_id, adapter, remote_id, note=None) -> None:
    now = utcnow()
    with tx(conn):
        # Persist the provider ID first, then mark success, in one transaction.
        conn.execute("UPDATE deliveries SET remote_id=%s, updated_at=%s WHERE delivery_id=%s", (remote_id, now, delivery_id))
        conn.execute(
            "INSERT INTO receipts (delivery_id, remote_id, adapter, simulated, label, recorded_at)"
            " VALUES (%s,%s,%s,1,%s,%s) ON CONFLICT DO NOTHING", (delivery_id, remote_id, adapter, RECEIPT_LABEL, now))
        conn.execute("UPDATE deliveries SET state='succeeded', last_error=%s, updated_at=%s WHERE delivery_id=%s",
                     (note, now, delivery_id))
        log_event(conn, "worker", "delivered", {"delivery_id": delivery_id, "remote_id": remote_id, "simulated": True})


class Worker:
    def __init__(self, conn, data_dir, worker_id=None, lease_seconds=300):
        self.conn = conn
        self.data_dir = Path(data_dir)
        self.worker_id = worker_id or f"worker-{uuid.uuid4().hex[:6]}"
        self.adapters = make_adapters(self.data_dir)
        self.lease_seconds = lease_seconds

    # Helpers
    def _delivery(self, delivery_id):
        return self.conn.execute("SELECT * FROM deliveries WHERE delivery_id=%s", (delivery_id,)).fetchone()

    def _set(self, delivery_id, state, error=None, expect=None) -> bool:
        sql = "UPDATE deliveries SET state=%s, last_error=%s, updated_at=%s WHERE delivery_id=%s"
        params = [state, redact(error), utcnow(), delivery_id]
        if expect:
            sql += " AND state=%s"
            params.append(expect)
        return self.conn.execute(sql, params).rowcount == 1

    def _result(self, delivery_id, state, detail):
        log.info("delivery %s -> %s: %s", delivery_id, state, detail)
        return {"delivery_id": delivery_id, "state": state, "detail": redact(detail)}

    def _claim(self, delivery_id) -> bool:
        cur = self.conn.execute(
            "UPDATE deliveries SET state='claimed', claimed_by=%s, claimed_at=%s, updated_at=%s "
            "WHERE delivery_id=%s AND state='queued'",
            (self.worker_id, utcnow(), utcnow(), delivery_id))
        return cur.rowcount == 1

    def _stop_variant(self, approval, state, reason, delivery_state="blocked"):
        with tx(self.conn):
            self.conn.execute(
                "UPDATE approvals SET status='invalidated', invalidated_reason=%s, invalidated_at=%s WHERE approval_id=%s",
                (reason, utcnow(), approval["approval_id"]))
            self.conn.execute("UPDATE variant_state SET state=%s, note=%s, updated_at=%s WHERE variant_id=%s",
                              (state, reason, utcnow(), approval["variant_id"]))
            self.conn.execute(
                "UPDATE deliveries SET state=%s, last_error=%s, updated_at=%s WHERE approval_id=%s AND state='claimed'",
                (delivery_state, reason, utcnow(), approval["approval_id"]))
            log_event(self.conn, self.worker_id, "blocked", {"approval_id": approval["approval_id"], "reason": reason})

    def _pause_account(self, account_id, why) -> None:
        log.warning("pausing writes for %s: %s", account_id, why)
        with tx(self.conn):
            self.conn.execute("UPDATE accounts SET writes_paused=1, pause_reason=%s WHERE account_id=%s",
                              (redact(why), account_id))
            log_event(self.conn, self.worker_id, "writes_paused", {"account_id": account_id, "reason": why})

    def _manual_export(self, d, pkg, unsupported) -> Path:
        folder = self.data_dir / "exports" / d["delivery_id"]
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "post.json").write_text(json.dumps({
            "label": "DEMO manual export: not published",
            "remote_id": None,
            "needs_native_features": unsupported,
            "account": pkg["identity"],
            "visibility": pkg["visibility"],
            "due_utc": pkg["due_utc"],
            "copy": pkg["copy"],
            "media": [{k: m[k] for k in ("asset_id", "path", "checksum")} for m in pkg["media"]],
        }, indent=2, ensure_ascii=False), encoding="utf-8")
        (folder / "README.txt").write_text(
            "DEMO manual export. Nothing was published and there is no remote ID.\n"
            f"The adapter cannot do: {', '.join(unsupported)}. Post it by hand in the app, then record the\n"
            "real post URL against this delivery.\n", encoding="utf-8")
        return folder

    # Main loop
    def run_once(self, now=None) -> list:
        now = now or utcnow()
        rows = self.conn.execute(
            "SELECT d.delivery_id FROM deliveries d JOIN approvals a ON a.approval_id=d.approval_id "
            "WHERE d.state='queued' AND a.due_utc <= %s ORDER BY a.due_utc, d.created_at", (now,)).fetchall()
        results = []
        for r in rows:
            if self._claim(r["delivery_id"]):
                results.append(self._process(r["delivery_id"]))
        return results

    def _process(self, delivery_id) -> dict:
        conn = self.conn
        d = self._delivery(delivery_id)
        a = conn.execute("SELECT * FROM approvals WHERE approval_id=%s", (d["approval_id"],)).fetchone()
        if a["status"] != "valid":
            self._set(delivery_id, "stopped", f"approval no longer valid: {a['invalidated_reason']}", expect="claimed")
            return self._result(delivery_id, "stopped", "approval no longer valid")
        vs = conn.execute("SELECT * FROM variant_state WHERE variant_id=%s", (a["variant_id"],)).fetchone()
        if vs["current_revision"] != a["revision"] or vs["state"] != "approved":
            why = f"variant changed since approval (now revision {vs['current_revision']}, {vs['state']})"
            self._set(delivery_id, "stopped", why, expect="claimed")
            return self._result(delivery_id, "stopped", why)

        vrow = review.variant_revision(conn, a["variant_id"], a["revision"])
        pkg = review.build_package(conn, vrow)
        route_now = (pkg["identity"]["account_id"], pkg["visibility"], pkg["due_utc"])
        route_approved = (a["account_id"], a["visibility"], a["due_utc"])
        if route_now != route_approved or d["account_id"] != a["account_id"]:
            why = (f"destination changed after approval: approved {route_approved[0]} / {route_approved[1]} / "
                   f"{route_approved[2]}, route is now {route_now[0]} / {route_now[1]} / {route_now[2]}")
            self._stop_variant(a, "blocked", why)
            return self._result(delivery_id, "blocked", why)
        if review.package_digest(pkg) != a["digest"]:
            changed = [m["asset_id"] for m in pkg["media"] if m["checksum"] != m["registered_checksum"]]
            if changed:
                why = f"media checksum changed after approval ({', '.join(changed)}): a new preview is required"
                self._stop_variant(a, "needs_review", why)
            else:
                why = "approved content changed after approval"
                self._stop_variant(a, "blocked", why)
            return self._result(delivery_id, "blocked", why)

        account = conn.execute("SELECT * FROM accounts WHERE account_id=%s", (a["account_id"],)).fetchone()
        if account["adapter"] != d["adapter"]:
            why = f"adapter {d['adapter']} is not the account's adapter {account['adapter']}; never switched automatically"
            self._set(delivery_id, "blocked", why, expect="claimed")
            return self._result(delivery_id, "blocked", why)
        adapter = self.adapters[d["adapter"]]

        unsupported = sorted(set(pkg["copy"].get("native_features", [])) - set(adapter.capabilities()["features"]))
        if unsupported:
            folder = self._manual_export(d, pkg, unsupported)
            why = f"needs native-only feature(s) {unsupported}; exported for manual posting to {folder}"
            self._set(delivery_id, "manual_export", why, expect="claimed")
            return self._result(delivery_id, "manual_export", why)

        if account["writes_paused"]:
            why = f"writes are paused for {account['account_id']}: {account['pause_reason']}"
            self._set(delivery_id, "paused", why, expect="claimed")
            return self._result(delivery_id, "paused", why)
        ok, why = adapter.check_permission(account["account_id"])
        if not ok:
            self._pause_account(account["account_id"], why)
            self._set(delivery_id, "paused", f"write permission missing: {why}", expect="claimed")
            return self._result(delivery_id, "paused", "write permission missing; writes paused, drafts kept")

        issues = adapter.validate(pkg)
        if issues:
            why = "adapter validation failed: " + "; ".join(issues)
            self._set(delivery_id, "blocked", why, expect="claimed")
            conn.execute("UPDATE variant_state SET note=%s WHERE variant_id=%s", (why, a["variant_id"]))
            return self._result(delivery_id, "blocked", why)

        cur = conn.execute(
            "UPDATE deliveries SET state='submitting', attempts=attempts+1, updated_at=%s "
            "WHERE delivery_id=%s AND state='claimed' AND claimed_by=%s", (utcnow(), delivery_id, self.worker_id))
        if cur.rowcount != 1:
            return self._result(delivery_id, "skipped", "claim lost before submit")
        try:
            remote_id = adapter.submit(pkg, d["key"])
        except ProviderTimeout as e:
            why = f"{e}; outcome unknown, a lookup must run before any retry"
            self._set(delivery_id, "unknown", why, expect="submitting")
            return self._result(delivery_id, "unknown", why)
        except PermissionDenied as e:
            self._pause_account(account["account_id"], str(e))
            self._set(delivery_id, "paused", f"write permission missing: {e}", expect="submitting")
            return self._result(delivery_id, "paused", "write permission missing; writes paused, drafts kept")
        except ProviderRejected as e:
            self._set(delivery_id, "failed", str(e), expect="submitting")
            return self._result(delivery_id, "failed", str(e))
        except Exception as e:  # anything else: we cannot know whether it was posted
            why = f"unexpected error after submit ({type(e).__name__}: {e}); outcome unknown"
            self._set(delivery_id, "unknown", why, expect="submitting")
            return self._result(delivery_id, "unknown", why)
        _record_success(conn, delivery_id, d["adapter"], remote_id)
        return self._result(delivery_id, "succeeded", f"simulated remote id {remote_id}")

    def reconcile(self) -> list:
        """Resolve unknown outcomes by lookup. Found: record the original ID. Not found: requeue only
        when the adapter's lookup is authoritative; otherwise leave it for a person."""
        out = []
        for d in self.conn.execute("SELECT * FROM deliveries WHERE state='unknown'").fetchall():
            adapter = self.adapters[d["adapter"]]
            remote_id = adapter.lookup(d["key"])
            if remote_id:
                _record_success(self.conn, d["delivery_id"], d["adapter"], remote_id, note="resolved by lookup")
                out.append(self._result(d["delivery_id"], "succeeded", f"lookup found {remote_id}"))
            elif adapter.capabilities().get("lookup", "").startswith("authoritative"):
                self._set(d["delivery_id"], "queued", "lookup found no post; safe to submit", expect="unknown")
                out.append(self._result(d["delivery_id"], "queued", "lookup found no post"))
            else:
                out.append(self._result(d["delivery_id"], "unknown", "lookup inconclusive; needs a person"))
        return out

    def recover_stale(self, now=None) -> None:
        """After a crash: a stale claim never reached submit, so it can be requeued; a stale
        'submitting' may have posted, so it becomes unknown."""
        now_dt = parse_utc(now) if now else dt.datetime.now(dt.timezone.utc)
        cutoff = (now_dt - dt.timedelta(seconds=self.lease_seconds)).strftime(UTC_FORMAT)
        self.conn.execute("UPDATE deliveries SET state='queued', claimed_by=NULL WHERE state='claimed' AND claimed_at < %s",
                          (cutoff,))
        self.conn.execute("UPDATE deliveries SET state='unknown', last_error='worker stopped mid-submit; lookup required' "
                          "WHERE state='submitting' AND updated_at < %s", (cutoff,))


def recoverable(conn) -> list:
    """Jobs the provider definitely refused: safe to retry with the same adapter."""
    return [dict(r) for r in conn.execute("SELECT * FROM deliveries WHERE state='failed' ORDER BY created_at")]


def retry_failed(conn, delivery_id, actor) -> None:
    with tx(conn):
        if conn.execute("UPDATE deliveries SET state='queued', updated_at=%s WHERE delivery_id=%s AND state='failed'",
                        (utcnow(), delivery_id)).rowcount != 1:
            raise ValueError(f"{delivery_id} is not a failed delivery")
        log_event(conn, actor, "retry", {"delivery_id": delivery_id})


def resume_account(conn, account_id, actor) -> None:
    with tx(conn):
        conn.execute("UPDATE accounts SET writes_paused=0, pause_reason=NULL WHERE account_id=%s", (account_id,))
        conn.execute("UPDATE deliveries SET state='queued', updated_at=%s WHERE account_id=%s AND state='paused'",
                     (utcnow(), account_id))
        log_event(conn, actor, "writes_resumed", {"account_id": account_id})


def after_restore(conn, actor="restore") -> list:
    """A restored snapshot cannot know what happened after it was taken, so every job that was not
    finished becomes 'unknown' and needs a lookup before anything is submitted."""
    with tx(conn):
        rows = [r["delivery_id"] for r in conn.execute(
            "SELECT delivery_id FROM deliveries WHERE state IN ('queued', 'claimed', 'submitting')")]
        conn.execute(
            "UPDATE deliveries SET state='unknown', last_error=%s, updated_at=%s "
            "WHERE state IN ('queued', 'claimed', 'submitting')",
            ("restored from a snapshot: lookup required before any submit", utcnow()))
        log_event(conn, actor, "restored", {"unknown": rows})
    return rows
