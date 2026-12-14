"""The review screen and its small JSON API, on 127.0.0.1 only."""

import json
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from . import demo, netguard, review
from .vault import get_logger, redact
from .worker import Worker

STATIC = Path(__file__).resolve().parent / "static"
CLIENT_HEADER = "X-Demo-Client"
log = get_logger()


class App:
    def __init__(self, data_dir, port, database=None):
        self.data_dir = Path(data_dir)
        self.port = port
        self.database = database
        self.conn = demo.setup(self.data_dir, database=database)
        self.allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}

    def state(self):
        return demo.ui_state(self.conn, self.data_dir)

    def post(self, path, body):
        m = re.fullmatch(r"/api/variants/([a-z0-9-]+)/(preview|approve|edit|reject|defer)", path)
        if m:
            variant_id, action = m.groups()
            if action == "preview":
                return review.preview(self.conn, self.data_dir, variant_id, demo.REVIEWER)
            if action == "approve":
                return {"approval_id": review.approve(self.conn, self.data_dir, variant_id, demo.REVIEWER)}
            if action == "edit":
                changes = body.get("copy")
                if not isinstance(changes, dict):
                    raise review.ReviewError("edit needs a JSON object in 'copy'")
                return {"revision": review.edit(self.conn, variant_id, changes, demo.REVIEWER)}
            if action == "reject":
                review.reject(self.conn, variant_id, demo.REVIEWER, body.get("reason") or "rejected in review")
                return {"ok": True}
            review.defer(self.conn, variant_id, demo.REVIEWER, body.get("reason") or "deferred in review")
            return {"ok": True}
        if path == "/api/worker/run":
            return {"results": Worker(self.conn, self.data_dir, "review-screen").run_once(now=demo.SIMULATED_NOW)}
        if path == "/api/worker/reconcile":
            return {"results": Worker(self.conn, self.data_dir, "review-screen").reconcile()}
        if path == "/api/demo/step6":
            return demo.run_step6(self.conn, self.data_dir)
        if path == "/api/demo/reset":
            self.conn.close()
            self.conn = demo.setup(self.data_dir, fresh=True, database=self.database)
            return {"ok": True}
        raise KeyError(path)


def make_handler(app: App):
    class Handler(BaseHTTPRequestHandler):
        server_version = "ContentSystemDemo/0.1"

        def log_message(self, fmt, *args):
            log.info("http " + fmt, *args)

        def _send(self, status, body, ctype="application/json; charset=utf-8"):
            data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False, indent=1, default=str).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy",
                             "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(data)

        def _host_ok(self):
            return self.headers.get("Host", "") in app.allowed_hosts

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, {"error": "unexpected Host header"})
            if self.path in ("/", "/index.html"):
                return self._send(200, (STATIC / "review.html").read_bytes(), "text/html; charset=utf-8")
            if self.path == "/review.js":
                return self._send(200, (STATIC / "review.js").read_bytes(), "text/javascript; charset=utf-8")
            if self.path == "/api/state":
                return self._send(200, app.state())
            return self._send(404, {"error": "not found"})

        def do_POST(self):
            # A custom header cannot be sent cross-site without a CORS preflight, which this server never grants.
            if not self._host_ok() or self.headers.get(CLIENT_HEADER) != "review-screen":
                return self._send(403, {"error": "forbidden"})
            length = int(self.headers.get("Content-Length") or 0)
            if length > 1_000_000:
                return self._send(413, {"error": "too large"})
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                return self._send(400, {"error": "body must be JSON"})
            try:
                return self._send(200, app.post(self.path, body))
            except review.NeedsPreview as e:
                return self._send(409, {"error": str(e), "needs_preview": True})
            except review.ReviewError as e:
                return self._send(409, {"error": str(e)})
            except KeyError:
                return self._send(404, {"error": "not found"})
            except Exception as e:
                log.exception("request failed")
                return self._send(500, {"error": redact(f"{type(e).__name__}: {e}")})

    return Handler


def serve(data_dir, port=4320, database=None):
    netguard.install(allow_loopback=True)
    app = App(data_dir, port, database)
    httpd = HTTPServer(("127.0.0.1", port), make_handler(app))
    print(f"Review screen (demo, fake accounts): http://127.0.0.1:{port}/   Ctrl+C stops it.", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
        app.conn.close()
