"""Launch the Paper Plane starter locally with Python 3.9+. No packages needed."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sqlite3
import webbrowser

ROOT = Path(__file__).resolve().parent
LIMIT = 4_000_000
os.umask(0o077)


def open_store(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = folder / "paper-plane.sqlite"
    if db.is_symlink():
        raise ValueError("Choose a private folder without linked files.")
    con = sqlite3.connect(db, timeout=5)
    con.execute("CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL)")
    return con


class Page(BaseHTTPRequestHandler):
    timeout = 6

    def log_message(self, *_):
        pass

    def reply(self, value, code=200):
        html = isinstance(value, bytes)
        data = value if html else json.dumps(value, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)

    def valid(self):
        return self.headers.get("Host") == self.server.address and self.path == self.server.key

    def workspace(self):
        space = self.headers.get("X-Paper-Plane")
        return space if space in ("practice", "personal") else None

    def do_GET(self):
        if not self.valid():
            return self.reply({}, 404)
        space = self.workspace()
        if not space:
            return self.reply(self.server.page)
        con = open_store(self.server.folder)
        try:
            row = con.execute("SELECT rev, body FROM workspace WHERE id=?", (space,)).fetchone()
            self.reply({"rev": row[0], "data": json.loads(row[1])} if row else {"rev": 0, "data": None})
        finally:
            con.close()

    def do_POST(self):
        space = self.workspace()
        if not (self.valid() and space and self.headers.get("Origin") == "http://" + self.server.address
                and self.headers.get_content_type() == "application/json"):
            return self.reply({}, 403)
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= LIMIT:
                return self.reply({}, 413)
            item = json.loads(self.rfile.read(n))
            rev = item["rev"]
            data = item["data"]
            if type(rev) is not int or rev < 0 or data["format"] != 1 or data["space"] != space:
                raise ValueError()
            body = json.dumps(data, ensure_ascii=False, allow_nan=False)
        except (ValueError, KeyError, TypeError, RecursionError):
            return self.reply({}, 400)
        con = open_store(self.server.folder)
        try:
            with con:
                con.execute("BEGIN IMMEDIATE")
                row = con.execute("SELECT rev FROM workspace WHERE id=?", (space,)).fetchone()
                if rev != (row[0] if row else 0):
                    return self.reply({}, 409)
                con.execute("INSERT OR REPLACE INTO workspace VALUES (?,?,?)", (space, rev+1, body))
            self.reply({"rev": rev+1})
        except sqlite3.Error:
            self.reply({}, 503)
        finally:
            con.close()


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--folder", type=Path, help="Private, unsynced save directory")
    args.add_argument("--no-browser", action="store_true")
    args.add_argument("--personal", action="store_true", help="Open the personal workspace first")
    opts = args.parse_args()
    folder = (opts.folder or Path.home() / ".paper-plane-starter").expanduser().resolve()
    print("Local unencrypted data folder:", folder)
    if not opts.folder and not folder.exists():
        if input("Create this private folder for your saves? [y/N] ").strip().lower() not in ("y", "yes"):
            return
    open_store(folder).close()
    with ThreadingHTTPServer(("127.0.0.1", 0), Page) as server:
        server.address = "127.0.0.1:" + str(server.server_port)
        server.key = "/" + secrets.token_urlsafe(24)
        server.folder = folder
        server.page = (ROOT / "Paper-Plane.html").read_bytes().replace(b'data-store="preview"', b'data-store="local"', 1)
        url = "http://" + server.address + server.key + ("#personal" if opts.personal else "")
        print("Keep this window open. Press Ctrl+C to quit. Open this address only on this device.", flush=True)
        print(url, flush=True)
        if not opts.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
