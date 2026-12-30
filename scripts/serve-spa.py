"""Serves the exported site (dist/) the way GitHub Pages does, for looking at it and for `npm run e2e`.

GitHub Pages answers "/puzzle" with puzzle.html, and an address there is no file for with
404.html and the status "404 Not Found". The site stands under BASE_PATH, as it does there; the
end-to-end tests also open its pages without it.
"""

import json
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


PROJECT = Path(__file__).resolve().parents[1]
ROOT = PROJECT / "dist"
BASE_PATH = json.loads((PROJECT / "app.json").read_text())["expo"]["experiments"].get("baseUrl", "")
MISSING_PAGE = "/404.html"


class PagesHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        if BASE_PATH and (path == BASE_PATH or path.startswith((f"{BASE_PATH}/", f"{BASE_PATH}?", f"{BASE_PATH}#"))):
            path = path[len(BASE_PATH):] or "/"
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
    print(f"Serving the site on http://localhost:8081{BASE_PATH}/")
    server.serve_forever()
