"""Shared test helpers for the step 7 provider checks: a recording fake HTTP provider and a test base.

Not a test module itself (unittest discovery only loads test*.py). No real provider host is contacted:
outbound network is blocked except loopback, and every test asserts no blocked attempt happened.
"""

import json
import os
import socket
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from content_system import db, netguard
from content_system.secretstore import SecretStore


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class FakeProvider:
    """A provider on 127.0.0.1 that records (method, path) of every request and answers from
    self.get(path, query, headers) / self.post(path, form, query, headers), which return
    (status, body) or (status, body, extra_headers)."""

    def __init__(self):
        self.requests = []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def _answer(self, result):
                status, body, headers = (tuple(result) + ({},))[:3]
                data = json.dumps(body if body is not None else {}).encode("utf-8")
                self.send_response(status)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _parts(self):
                parsed = urllib.parse.urlsplit(self.path)
                fake.requests.append((self.command, parsed.path))
                return parsed.path, dict(urllib.parse.parse_qsl(parsed.query))

            def do_GET(self):  # noqa: N802
                path, query = self._parts()
                self._answer(fake.get(path, query, self.headers))

            def do_POST(self):  # noqa: N802
                path, query = self._parts()
                length = int(self.headers.get("Content-Length") or 0)
                form = dict(urllib.parse.parse_qsl(self.rfile.read(length).decode("ascii")))
                self._answer(fake.post(path, form, query, self.headers))

            def do_PUT(self):  # noqa: N802
                self._parts()
                self._answer((405, {"message": "not in the fake"}))

            do_DELETE = do_PATCH = do_PUT

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def get(self, path, query, headers):
        return 405, {"message": "not in the fake"}

    def post(self, path, form, query, headers):
        return 405, {"message": "not in the fake"}

    def stop(self):
        self.server.shutdown()
        self.server.server_close()

    def secrets(self) -> list:
        """Every value that must never appear in a report, the database, a log or a status file."""
        return []


class ProviderCase(unittest.TestCase):
    fake_class = FakeProvider

    def setUp(self):
        netguard.install(allow_loopback=True)
        netguard.reset_attempts()
        self._tmp = tempfile.TemporaryDirectory(prefix="content-live-", ignore_cleanup_errors=True)
        self.tmp = Path(self._tmp.name)
        self.store = SecretStore(self.tmp / "secrets")
        env = mock.patch.dict(os.environ, {"CONTENT_SECRETS_DIR": str(self.store.dir),
                                           "CONTENT_STATUS_DIR": str(self.tmp / "status")})
        env.start()
        self.addCleanup(env.stop)
        self.fake = self.fake_class()
        self.port = free_port()
        self.conn = None

    def tearDown(self):
        if self.conn is not None:
            self.conn.close()
        self.fake.stop()
        netguard.uninstall()
        self._tmp.cleanup()
        self.assertEqual(netguard.attempts(), [], "a blocked network attempt happened")

    def database(self):
        name = "cs_test_" + uuid.uuid4().hex[:12]
        db.create_database(name)
        self.addCleanup(db.drop_database, name)
        self.conn = db.connect(name)
        db.migrate(self.conn)
        return name

    def browser(self):
        """Stands in for Deepak's browser: follows the provider's redirect back to the callback."""
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        def visit(url):
            def run():
                with opener.open(url, timeout=10) as resp:
                    resp.read()
            threading.Thread(target=run, daemon=True).start()
        return visit

    @staticmethod
    def redirect_location(url) -> str:
        """Open the sign-in URL without following the redirect; return where it points (paste mode)."""
        class Stop(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args, **kwargs):
                return None

        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), Stop())
        try:
            opener.open(url, timeout=10)
        except urllib.error.HTTPError as e:
            return e.headers["Location"]
        raise AssertionError("the sign-in page did not redirect")

    def assert_no_secrets(self, *texts):
        for text in texts:
            for value in self.fake.secrets():
                self.assertNotIn(value, text)

    def status_files(self) -> str:
        status = self.tmp / "status"
        return (status / "platforms.json").read_text(encoding="utf-8") + (status / "platforms.md").read_text(
            encoding="utf-8")
