"""Serves the exported site (dist/) the way GitHub Pages does, for looking at it and for `npm run e2e`.

GitHub Pages answers "/puzzle" with puzzle.html, and an address there is no file for with
404.html and the status "404 Not Found".
"""

from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "dist"
MISSING_PAGE = "/404.html"


class PagesHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        file = super().translate_path(path)
        page = f"{file}.html"
        return page if not Path(file).exists() and Path(page).is_file() else file

    def send_head(self):
        found = Path(self.translate_path(self.path))
        self.is_missing = not (found.is_file() or (found / "index.html").is_file())
        if self.is_missing:
            self.path = MISSING_PAGE
        return super().send_head()

    def send_response(self, code, message=None):
        if code == HTTPStatus.OK and getattr(self, "is_missing", False):
            code = HTTPStatus.NOT_FOUND
        super().send_response(code, message)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 8081), PagesHandler)
    print("Serving the site on http://localhost:8081/")
    server.serve_forever()
