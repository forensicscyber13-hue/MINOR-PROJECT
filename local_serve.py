"""Serve the test build same-origin and proxy API calls to a LOCAL backend.

Used by the workflow UI test: the exact production bundle (frontend/dist-test)
against a local uvicorn on 127.0.0.1:8005 with a fresh database — the live
Render deployment is never touched by tests that mutate state.
"""
import http.client
import http.server
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "frontend" / "dist-test"
UPSTREAM_HOST = "127.0.0.1"
UPSTREAM_PORT = 8005
PORT = 9001

API_PREFIXES = (
    "/auth", "/users", "/cases", "/evidence", "/anti-trace",
    "/threat-replay", "/investigation", "/audit", "/health",
    "/reports", "/feedback", "/notifications", "/assignments",
    "/dashboard",
)
# Prefixes that are never SPA routes -> always proxied.
ALWAYS_API = {"auth", "users", "health"}


def _is_api_path(path: str) -> bool:
    """Distinguish SPA routes from API calls.

    /evidence  (bare)          -> SPA route
    /evidence/3/upload         -> API
    /cases/                    -> API (trailing slash)
    /cases                     -> SPA route
    /reports/mine              -> API
    /reports                   -> SPA route
    """
    clean = path.split("?", 1)[0]
    parts = [p for p in clean.split("/") if p]
    if not parts:
        return False
    head = parts[0]
    if not any(clean == p or clean.startswith(p + "/") for p in API_PREFIXES):
        return False
    if head in ALWAYS_API:
        return True
    return len(parts) > 1 or clean.endswith("/")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _is_api(self):
        return _is_api_path(self.path)

    def _proxy(self):
        parsed = urllib.parse.urlsplit(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None

        conn = http.client.HTTPConnection(UPSTREAM_HOST, UPSTREAM_PORT, timeout=120)
        headers = {}
        for k, v in self.headers.items():
            lk = k.lower()
            if lk in ("host", "connection", "content-length", "accept-encoding"):
                continue
            headers[k] = v
        headers["Host"] = f"{UPSTREAM_HOST}:{UPSTREAM_PORT}"
        try:
            conn.request(self.command, self.path, body=body, headers=headers)
            resp = conn.getresponse()
            data = resp.read()
        except Exception as exc:  # pragma: no cover
            self.send_response(502)
            self.end_headers()
            self.wfile.write(f"proxy error: {exc}".encode())
            return
        finally:
            conn.close()

        self.send_response(resp.status)
        skip = {"transfer-encoding", "content-encoding", "content-length", "connection"}
        for k, v in resp.getheaders():
            if k.lower() in skip:
                continue
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        # A browser navigation (Accept: text/html) to a dynamic SPA route such
        # as /cases/12 or /reports/3 must serve the app shell — the API JSON
        # is only for XHR (axios sends Accept: application/json). Mirrors
        # backend main._is_dynamic_spa_route so direct URLs / refresh work.
        accept = self.headers.get("Accept", "")
        if (
            self._is_api()
            and "text/html" in accept
            and "." not in self.path.rsplit("/", 1)[-1]
        ):
            self.path = "/index.html"
            super().do_GET()
            return
        if self._is_api():
            self._proxy()
        else:
            path = self.translate_path(self.path)
            if not Path(path).exists() and "." not in self.path.rsplit("/", 1)[-1]:
                self.path = "/index.html"
            super().do_GET()

    def do_POST(self):
        self._proxy()

    def do_PUT(self):
        self._proxy()

    def do_PATCH(self):
        self._proxy()

    def do_DELETE(self):
        self._proxy()

    def do_OPTIONS(self):
        # Same-origin test build: answer preflight locally.
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def log_message(self, fmt, *args):
        if self._is_api():
            print(f"  API {fmt % args}")


if __name__ == "__main__":
    print(f"serving {ROOT} on http://127.0.0.1:{PORT}, API -> {UPSTREAM_HOST}:{UPSTREAM_PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
