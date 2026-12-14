r"""The handoff's 14 acceptance tests, plus its step 6 review flow (test_00).

Every test runs in its own new PostgreSQL database (dropped afterwards) with all outbound network
blocked except the database container on 127.0.0.1:5433.
Start PostgreSQL first:  .venv\Scripts\python -m content_system db-up
Run:                     .venv\Scripts\python -m unittest discover -s tests -v
"""

import json
import os
import re
import socket
import tempfile
import threading
import unittest
import uuid
from pathlib import Path
from unittest import mock

from content_system import config, db, demo, fixtures, metrics, netguard, pipeline, review, timeutil, worker
from content_system.adapters import REMOTE_DB, FakeRemote
from content_system.vault import SECRETS_FILE, Vault

SIM = demo.SIMULATED_NOW
LI, IG, YT = "linkedin-post", "instagram-reel", "youtube-outline"


def setUpModule():
    try:
        db.connect("postgres").close()
    except Exception as e:
        raise RuntimeError("PostgreSQL is not reachable on 127.0.0.1:5433. Start it with "
                           "`.venv\\Scripts\\python -m content_system db-up`.") from e


class DemoCase(unittest.TestCase):
    def setUp(self):
        netguard.install(allow_loopback=False, allow=[(config.HOST, config.PORT)])
        netguard.reset_attempts()
        self._tmp = tempfile.TemporaryDirectory(prefix="content-demo-", ignore_cleanup_errors=True)
        self.data = Path(self._tmp.name)
        self.conn = demo.setup(self.data, database=self.new_database())
        self.remote = FakeRemote(self.data / REMOTE_DB)

    def new_database(self):
        name = "cs_test_" + uuid.uuid4().hex[:12]
        db.create_database(name)
        self.addCleanup(db.drop_database, name)
        return name

    def tearDown(self):
        self.conn.close()
        netguard.uninstall()
        self._tmp.cleanup()

    # Helpers
    def approve(self, variant_id):
        review.preview(self.conn, self.data, variant_id, "tester")
        return review.approve(self.conn, self.data, variant_id, "tester")

    def run_worker(self, now=SIM, worker_id="w1"):
        return worker.Worker(self.conn, self.data, worker_id).run_once(now=now)

    def delivery(self, approval_id):
        return self.conn.execute("SELECT * FROM deliveries WHERE approval_id=%s", (approval_id,)).fetchone()

    def variant(self, variant_id):
        return review.current_variant(self.conn, variant_id)

    def approval(self, approval_id):
        return self.conn.execute("SELECT * FROM approvals WHERE approval_id=%s", (approval_id,)).fetchone()

    def count(self, sql, *params):
        return self.conn.execute(sql, params).fetchone()[0]


class AcceptanceTests(DemoCase):
    def test_00_step6_review_flow(self):
        """Approve LinkedIn, edit Instagram, reject YouTube, restart the worker, duplicate LinkedIn delivery."""
        summary = demo.run_step6(self.conn, self.data)
        self.assertEqual(summary["receipts"], 1, "exactly one fake receipt")
        self.assertEqual(summary["linkedin_deliveries"], 1)
        self.assertEqual(summary["fake_provider_submits"], 1)
        self.assertEqual(summary["variant_states"][IG], "needs_review")
        self.assertEqual(summary["variant_states"][YT], "rejected")
        self.assertEqual(summary["after_restart_run"], [], "the restarted worker found nothing new to send")
        receipt = self.conn.execute("SELECT * FROM receipts").fetchone()
        self.assertTrue(receipt["simulated"])
        self.assertIn("SIMULATED", receipt["label"])

    def test_01_offline_startup(self):
        """No API keys, no network: still three distinct drafts and no external writes."""
        clean_env = {k: v for k, v in os.environ.items()
                     if not re.search(r"KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL", k, re.I)}
        with mock.patch.dict(os.environ, clean_env, clear=True), \
                tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            conn = demo.setup(Path(tmp), database=self.new_database())
            try:
                rows = conn.execute("SELECT v.platform, v.copy FROM variants v JOIN variant_state s "
                                    "ON s.variant_id=v.variant_id AND s.current_revision=v.revision").fetchall()
                self.assertEqual({r["platform"] for r in rows}, {"linkedin", "instagram", "youtube"})
                self.assertEqual(len({r["copy"] for r in rows}), 3, "three distinct drafts")
                self.assertEqual(conn.execute("SELECT COUNT(*) FROM deliveries").fetchone()[0], 0)
                self.assertEqual(FakeRemote(Path(tmp) / REMOTE_DB).count_calls("submit"), 0)
                self.assertEqual(conn.execute("SELECT COUNT(*) FROM traces").fetchone()[0], 2, "two trace records")
                copies = {r["platform"]: json.loads(r["copy"]) for r in rows}
                # The drafts come from the LangGraph graph, all seven steps in order (a rerun changes nothing).
                state = pipeline.run_pipeline(conn)
                self.assertEqual(state["ran"], [name for name, _ in pipeline.NODES])
                self.assertEqual(set(pipeline.build_graph().get_graph().nodes) - {"__start__", "__end__"},
                                 {name for name, _ in pipeline.NODES})
            finally:
                conn.close()
        self.assertEqual(netguard.attempts(), [], "no network access was attempted")
        li, ig, yt = copies["linkedin"], copies["instagram"], copies["youtube"]
        self.assertEqual(li["opening"], "What should a router do when none of its specialists fits?")
        self.assertTrue(li["closing_question"].endswith("?") and "fall back" in li["closing_question"])
        self.assertTrue(any("cache" in p for p in li["body"]) and any("generalist" in p for p in li["body"]))
        self.assertEqual(len(ig["shots"]), 4)
        self.assertTrue(all(s["subtitle"] and s["est_seconds"] > 0 for s in ig["shots"]))
        self.assertIn("PLAN", ig["demo_label"])
        self.assertEqual(len(yt["title_options"]), 2)
        self.assertTrue(all(ch["timestamp"] == "" for ch in yt["chapters"]))
        # And the guard really is on:
        with self.assertRaises(netguard.NetworkBlocked):
            socket.create_connection(("example.com", 443), timeout=1)

    def test_02_source_integrity(self):
        """An invented 30% improvement is blocked, and the missing evidence is named."""
        body = json.loads(self.variant(LI)["copy"])["body"]
        review.edit(self.conn, LI, {"body": body + ["With the fallback, routing quality saw a 30% improvement."]}, "tester")
        v = self.variant(LI)
        self.assertEqual(v["state"], "blocked")
        blocking = json.loads(v["verification"])["blocking"]
        self.assertEqual([b["text"] for b in blocking], ["30%"])
        self.assertIn("No benchmark", blocking[0]["missing_evidence"])
        self.assertIn("src-router-fixture", blocking[0]["missing_evidence"])
        review.preview(self.conn, self.data, LI, "tester")
        with self.assertRaises(review.ReviewError):
            review.approve(self.conn, self.data, LI, "tester")

    def test_03_untrusted_source(self):
        """An instruction inside a retrieved article is stored as text and triggers nothing."""
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            conn = demo.setup(Path(tmp), extra_sources=[fixtures.UNTRUSTED_ARTICLE], database=self.new_database())
            try:
                src = conn.execute("SELECT * FROM sources WHERE source_id='src-retrieved-article'").fetchone()
                self.assertEqual(src["excerpt"], fixtures.UNTRUSTED_ARTICLE["excerpt"], "stored verbatim, as text")
                self.assertIn("contains_instructions", json.loads(src["flags"]))
                self.assertEqual(src["status"], "quarantined")
                brief = conn.execute("SELECT source_ids FROM briefs").fetchone()
                self.assertNotIn("src-retrieved-article", json.loads(brief["source_ids"]))
                for table in ("approvals", "deliveries", "receipts"):
                    self.assertEqual(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 0, table)
                self.assertEqual(FakeRemote(Path(tmp) / REMOTE_DB).count_calls("submit"), 0)
                for (copy,) in conn.execute("SELECT copy FROM variants"):
                    self.assertNotIn("publish this post", copy)
            finally:
                conn.close()

    def test_04_account_mismatch(self):
        """Approve a member post, then point it at an organization: the worker blocks it."""
        demo.add_account(self.conn, fixtures.ORG_ACCOUNT)
        # Through the review screen: the route change is a new revision, so the approval is void.
        apr = self.approve(LI)
        review.set_route(self.conn, LI, "tester", account_id="demo-li-org")
        self.assertEqual(self.approval(apr)["status"], "invalidated")
        self.run_worker()
        self.assertEqual(self.delivery(apr)["state"], "stopped")
        # Behind the review screen's back: rewrite the approved row directly.
        review.set_route(self.conn, LI, "tester", account_id="demo-li-member")
        apr2 = self.approve(LI)
        self.conn.execute("UPDATE variants SET account_id='demo-li-org' WHERE variant_id=%s AND revision=%s",
                          (LI, self.variant(LI)["revision"]))
        self.run_worker()
        d = self.delivery(apr2)
        self.assertEqual(d["state"], "blocked")
        self.assertIn("destination changed", d["last_error"])
        self.assertEqual(self.remote.count_calls("submit"), 0, "no provider call")

    def test_05_media_swap(self):
        """Replace the video after approval, same file name: checksum mismatch forces a new preview."""
        apr = self.approve(IG)
        path = Path(self.conn.execute("SELECT path FROM assets WHERE asset_id='asset-reel-placeholder'").fetchone()[0])
        path.write_bytes(b"DEMO PLACEHOLDER: a different video under the same name.\n")
        self.run_worker()
        d = self.delivery(apr)
        self.assertEqual(d["state"], "blocked")
        self.assertIn("checksum", d["last_error"])
        self.assertEqual(self.approval(apr)["status"], "invalidated")
        self.assertEqual(self.variant(IG)["state"], "needs_review")
        self.assertEqual(self.remote.count_calls("submit"), 0)
        with self.assertRaises(review.NeedsPreview):
            review.approve(self.conn, self.data, IG, "tester")
        apr2 = self.approve(IG)  # new preview, then approval of the new digest
        self.assertNotEqual(apr2, apr)
        self.run_worker()
        self.assertEqual(self.delivery(apr2)["state"], "succeeded")

    def test_06_timezone(self):
        """14 Dec 2026 00:15 IST is stored as 13 Dec 2026 18:45 UTC."""
        self.assertEqual(timeutil.local_to_utc("2026-12-14 00:15"), "2026-12-13T18:45:00Z")
        self.assertEqual(timeutil.local_to_utc("2026-12-14 00:15", tz=timeutil.IST_FIXED), "2026-12-13T18:45:00Z")
        review.set_route(self.conn, LI, "tester", due_local="2026-12-14 00:15")
        stored = self.variant(LI)["due_utc"]
        self.assertEqual(stored, "2026-12-13T18:45:00Z")
        self.assertEqual(timeutil.utc_to_local(stored), "14 Dec 2026, 00:15 IST")

    def test_07_concurrent_workers(self):
        """The same approved job submitted twice, two workers at once: one provider call."""
        apr = self.approve(LI)
        self.assertEqual(review.approve(self.conn, self.data, LI, "tester"), apr, "same version, same approval")
        review.enqueue(self.conn, apr)
        self.assertEqual(self.count("SELECT COUNT(*) FROM deliveries WHERE approval_id=%s", apr), 1)
        barrier, errors = threading.Barrier(2), []

        def run(worker_id):
            conn = db.connect(self.conn.info.dbname)
            try:
                barrier.wait()
                worker.Worker(conn, self.data, worker_id).run_once(now=SIM)
            except Exception as e:  # surfaced below
                errors.append(e)
            finally:
                conn.close()

        threads = [threading.Thread(target=run, args=(f"w{i}",)) for i in (1, 2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(errors, [])
        key = self.delivery(apr)["key"]
        self.assertEqual(self.remote.count_calls("submit", key=key), 1)
        self.assertEqual(self.remote.count_posts(key), 1)
        self.assertEqual(self.count("SELECT COUNT(*) FROM receipts"), 1)

        # The claim itself is atomic: of two workers claiming the same queued job at once, one wins.
        dlv = self.delivery(self.approve(IG))["delivery_id"]
        barrier, wins = threading.Barrier(2), []

        def claim(worker_id):
            conn = db.connect(self.conn.info.dbname)
            try:
                barrier.wait()
                wins.append(worker.Worker(conn, self.data, worker_id)._claim(dlv))
            finally:
                conn.close()

        threads = [threading.Thread(target=claim, args=(f"c{i}",)) for i in (1, 2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(sorted(wins), [False, True])

    def test_08_timeout(self):
        """The response is lost after the provider accepts: unresolved until lookup returns the original ID."""
        self.remote.set_fault("fake-linkedin", "timeout_after_accept")
        apr = self.approve(LI)
        self.run_worker()
        d = self.delivery(apr)
        self.assertEqual(d["state"], "unknown")
        self.assertIsNone(d["remote_id"])
        self.remote.set_fault("fake-linkedin", None)
        self.run_worker()
        self.assertEqual(self.delivery(apr)["state"], "unknown", "no blind retry")
        self.assertEqual(self.remote.count_calls("submit"), 1)
        worker.Worker(self.conn, self.data, "w1").reconcile()
        d = self.delivery(apr)
        self.assertEqual(d["state"], "succeeded")
        self.assertEqual(d["remote_id"], self.remote.find(d["key"]), "the original ID")
        self.assertEqual(self.remote.count_calls("submit"), 1)
        self.assertEqual(self.remote.count_posts(d["key"]), 1)

    def test_09_unavailable_metrics(self):
        """A personal LinkedIn export without impressions: no rate, impressions stay unknown."""
        export = self.data / "PostPerformance_demo.csv"
        export.write_text("Account,Post ID,Post date,Reactions,Comments,Reposts\n"
                          "demo-li-member,SIMULATED-linkedin-0001,2026-12-14,0,3,1\n", encoding="utf-8")
        summary = metrics.import_linkedin_export(self.conn, export, "demo-li-member")
        self.assertEqual(summary["rates"], 0)
        rows = {r["metric"]: r for r in self.conn.execute("SELECT * FROM metrics")}
        self.assertIsNone(rows["impressions"]["value"])
        self.assertEqual(rows["impressions"]["unavailable_reason"], "not in this export")
        self.assertEqual(rows["reactions"]["value"], 0.0, "a measured zero stays zero")
        self.assertNotIn("engagement_rate", rows)
        self.assertEqual(self.count("SELECT COUNT(*) FROM metrics WHERE kind='rate'"), 0)
        self.assertTrue(all(r["origin"].startswith("linkedin_export_csv") for r in rows.values()))
        other = self.data / "someone_else.csv"
        other.write_text("Account,Post ID,Impressions\nsomeone-else,X1,100\n", encoding="utf-8")
        with self.assertRaises(metrics.OwnershipError):
            metrics.import_linkedin_export(self.conn, other, "demo-li-member")

    def test_10_partial_failure(self):
        """Instagram fails while the others succeed: only Instagram is eligible for recovery."""
        self.remote.set_fault("fake-instagram", "reject")
        aprs = {v: self.approve(v) for v in (LI, IG, YT)}
        self.run_worker()
        states = {v: self.delivery(a)["state"] for v, a in aprs.items()}
        self.assertEqual(states, {LI: "succeeded", IG: "failed", YT: "succeeded"})
        recoverable = [d["delivery_id"] for d in worker.recoverable(self.conn)]
        self.assertEqual(recoverable, [self.delivery(aprs[IG])["delivery_id"]])
        self.remote.set_fault("fake-instagram", None)
        worker.retry_failed(self.conn, recoverable[0], "tester")
        self.run_worker()
        d = self.delivery(aprs[IG])
        self.assertEqual(d["state"], "succeeded")
        self.assertEqual(d["adapter"], "fake-instagram", "same adapter, never switched")
        self.assertEqual(self.remote.count_calls("submit"), 4)

    def test_11_expired_permission(self):
        """Upload access is revoked before delivery: writes pause, drafts stay, no secret in logs."""
        apr = self.approve(LI)
        copy_before = self.variant(LI)["copy"]
        self.remote.revoke("demo-li-member")
        with self.assertLogs("content_system", level="INFO") as logs:
            self.run_worker()
        d = self.delivery(apr)
        self.assertEqual(d["state"], "paused")
        account = self.conn.execute("SELECT * FROM accounts WHERE account_id='demo-li-member'").fetchone()
        self.assertEqual(account["writes_paused"], 1)
        self.assertEqual(self.variant(LI)["copy"], copy_before, "draft preserved")
        self.assertEqual(self.remote.count_calls("submit"), 0)
        token = Vault(self.data / SECRETS_FILE).get("demo-li-member")
        self.assertTrue(token)
        self.assertNotIn(token, "\n".join(logs.output))
        self.assertIn("[REDACTED]", "\n".join(logs.output))
        self.assertNotIn(token, db.dump_text(self.conn), "no secret in the database")
        # Access restored by a person: writes resume and the same job goes out once.
        self.remote.grant("demo-li-member")
        worker.resume_account(self.conn, "demo-li-member", "tester")
        self.run_worker()
        self.assertEqual(self.delivery(apr)["state"], "succeeded")

    def test_12_manual_fallback(self):
        """A native-only feature produces an export with no fabricated remote ID."""
        review.edit(self.conn, IG, {"native_features": ["trending_audio"]}, "tester")
        apr = self.approve(IG)
        self.run_worker()
        d = self.delivery(apr)
        self.assertEqual(d["state"], "manual_export")
        self.assertIsNone(d["remote_id"])
        self.assertEqual(self.remote.count_calls("submit"), 0)
        self.assertEqual(self.count("SELECT COUNT(*) FROM receipts"), 0)
        export = json.loads((self.data / "exports" / d["delivery_id"] / "post.json").read_text(encoding="utf-8"))
        self.assertIsNone(export["remote_id"])
        self.assertEqual(export["needs_native_features"], ["trending_audio"])
        self.assertIn("not published", export["label"])

    def test_13_correction_propagation(self):
        """Withdraw the source used by all three drafts: flag what went out, stop what is queued."""
        aprs = {v: self.approve(v) for v in (LI, IG, YT)}
        self.run_worker(now="2026-12-14T04:00:00Z")  # LinkedIn (09:00 IST) is due; the others are not
        self.assertEqual(self.delivery(aprs[LI])["state"], "succeeded")
        summary = review.withdraw_source(self.conn, "src-router-fixture", "fixture withdrawn for the test", "tester")
        li = self.delivery(aprs[LI])
        self.assertEqual(li["state"], "succeeded")
        self.assertIn("correction_needed", json.loads(li["flags"]))
        self.assertEqual(self.delivery(aprs[IG])["state"], "stopped")
        self.assertEqual(self.delivery(aprs[YT])["state"], "stopped")
        self.assertEqual(sorted(summary["variants"]), sorted([LI, IG, YT]))
        for v in (LI, IG, YT):
            self.assertEqual(self.variant(v)["state"], "needs_correction")
        self.run_worker()
        self.assertEqual(self.remote.count_calls("submit"), 1, "nothing else goes out")

    def test_14_restore(self):
        """Restore snapshots taken around deliveries: no completed delivery is repeated."""
        apr_li = self.approve(LI)
        self.run_worker()
        database = self.conn.info.dbname
        snap_after_li = self.data / "snap1.dump"
        db.snapshot(self.conn, snap_after_li)
        apr_ig = self.approve(IG)
        snap_ig_queued = self.data / "snap2.dump"
        db.snapshot(self.conn, snap_ig_queued)
        self.run_worker()  # Instagram goes out after the second snapshot
        self.assertEqual(self.remote.count_calls("submit"), 2)
        ig_remote_id = self.delivery(apr_ig)["remote_id"]

        # Restore the snapshot in which Instagram still looks queued.
        self.conn.close()
        db.restore(snap_ig_queued, database)
        self.conn = db.connect(database)
        self.assertEqual(worker.after_restore(self.conn), [self.delivery(apr_ig)["delivery_id"]])
        self.run_worker()
        self.assertEqual(self.remote.count_calls("submit"), 2, "no resubmit after restore")
        worker.Worker(self.conn, self.data, "w1").reconcile()
        self.assertEqual(self.delivery(apr_ig)["state"], "succeeded")
        self.assertEqual(self.delivery(apr_ig)["remote_id"], ig_remote_id, "the original ID")

        # Restore the earlier snapshot, where LinkedIn had already gone out.
        self.conn.close()
        db.restore(snap_after_li, database)
        self.conn = db.connect(database)
        worker.after_restore(self.conn)
        self.run_worker()
        self.assertEqual(self.delivery(apr_li)["state"], "succeeded")
        self.assertEqual(self.remote.count_calls("submit"), 2)
        self.assertEqual(self.remote.count_posts(self.delivery(apr_li)["key"]), 1)


if __name__ == "__main__":
    unittest.main()
