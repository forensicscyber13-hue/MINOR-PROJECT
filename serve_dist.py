"""Serve frontend/dist exactly like Netlify would (SPA fallback, no API here).

The build has VITE_API_BASE_URL=https://evidencefusion-api-6ggi.onrender.com
baked in, so API calls go to the live Render backend - the same topology the
deployed site will have.
"""
import http.server
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "frontend" / "dist"
PORT = 9000


class SPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        """Unknown paths fall back to index.html (React Router deep links)."""
        path = self.translate_path(self.path)
        if not Path(path).exists() and "." not in self.path.rsplit("/", 1)[-1]:
            self.path = "/index.html"
        return super().send_head()

    def log_message(self, fmt, *args):
        if "/assets/" not in (args[0] if args else ""):
            print(f"  {self.address_string()} {fmt % args}")


if __name__ == "__main__":
    print(f"serving {ROOT} on http://127.0.0.1:{PORT} (API -> Render)")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), SPAHandler).serve_forever()
