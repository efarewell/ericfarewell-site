"""Launch the Second Brain starter locally with Python 3.9+. No packages needed."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sqlite3
from contextlib import contextmanager
from http.client import HTTPConnection
from tempfile import TemporaryDirectory
from threading import Thread

ROOT = Path(__file__).resolve().parent
LIMIT = 4_000_000
os.umask(0o077)


def open_store(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    legacy = folder / "paper-plane.sqlite"
    db = folder / "secondbrain.sqlite"
    if legacy.is_file() and not db.exists():
        db = legacy
    if db.is_symlink():
        raise ValueError("Choose a private folder without linked files.")
    con = sqlite3.connect(db, timeout=5)
    con.execute("CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL)")
    return con


def library(file="history.py"):
    import importlib.util
    path = ROOT / file
    if path.is_symlink() or not path.is_file():
        raise ValueError("Missing history module.")
    spec = importlib.util.spec_from_file_location("local_history", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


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
            if "history" in item:
                if space != "personal" or type(rev) is not int or n > 32000:
                    return self.reply({}, 403)
                con = open_store(self.server.folder)
                try:
                    saved = con.execute("SELECT rev,body FROM workspace WHERE id=?", (space,)).fetchone()
                    if rev != (saved[0] if saved else 0):
                        return self.reply({}, 409)
                    people = json.loads(saved[1])["people"] if saved else []
                    if item["history"]["op"].startswith("daily_"):
                        data = json.loads(saved[1]) if saved else {}
                        result = library('daily.py').api(self.server.folder,item['history'],data)
                    else:
                        result = library().handle(self.server.folder, item["history"], people, self.server.model_enabled)
                    return self.reply(result)
                except Exception:
                    return self.reply({}, 400)
                finally:
                    con.close()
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


@contextmanager
def local_server(folder):
    with ThreadingHTTPServer(("127.0.0.1", 0), Page) as server:
        server.address = "127.0.0.1:" + str(server.server_port)
        server.key = "/" + secrets.token_urlsafe(24)
        server.folder = folder
        server.model_enabled = False
        server.page = (ROOT / "Second-Brain.html").read_bytes().replace(b'data-store="preview"', b'data-store="local"', 1)
        yield server


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


@contextmanager
def test_session(folder):
    with local_server(folder) as server:
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


def exchange(server, space=None, item=None, expected=200):
    headers = {}
    if space:
        headers["X-Paper-Plane"] = space
    if item is not None:
        headers.update({"Origin": "http://" + server.address, "Content-Type": "application/json"})
    conn = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
    try:
        conn.request("GET" if item is None else "POST", server.key,
                     body=None if item is None else json.dumps(item), headers=headers)
        response = conn.getresponse()
        data = response.read()
        require(response.status == expected, "Unexpected local response during the check.")
        return json.loads(data) if space else data
    finally:
        conn.close()


def check():
    """Exercise the real loopback service. Never open personal data or a browser."""
    space = "practice"
    sample = dict(format=1, space=space, name="Example", theme="Night", type="Book",
                  people=[], work=[], notes=[], pins=[], rest="",
                  days=[dict(day="2026-04-15", intent="Take a walk", memory="First heron")],
                  receipts=[dict(day="2026-04-15", name="Proofs", result="Partial", proof="Read two", gap="Two left")],
                  reminders=[dict(id="r1", title="Return the level", who="", work="", due="", done=False)])
    with TemporaryDirectory(prefix="check-", dir=ROOT) as tmp:
        trial = Path(tmp) / "trial"
        with test_session(trial) as server:
            page = exchange(server)
            require(b'data-store="local"' in page and b"<script" in page, "Starter page unavailable.")
            require(exchange(server, space) == {"rev": 0, "data": None}, "Expected empty practice data.")
            write = {"rev": 0, "data": sample}
            require(exchange(server, space, write) == {"rev": 1}, "Could not save the example.")
            exchange(server, space, write, expected=409)
            require(exchange(server, "personal") == {"rev": 0, "data": None}, "Workspace separation failed.")
        with test_session(trial) as server:
            saved = exchange(server, space)
            require(saved == {"rev": 1, "data": sample}, "Data changed on restart.")
            backup = json.dumps(saved["data"])
        with test_session(Path(tmp) / "restore") as server:
            exchange(server, space, {"rev": 0, "data": json.loads(backup)})
            require(exchange(server, space) == saved, "JSON round trip failed.")
    print("Passed: local page, save, stale edit rejection, workspace separation, restart and JSON recovery.")
    print("No browser opened. The interface and its export and restore buttons still need a manual check.")


def guided_example(folder):
    """One disposable, fully linked fictional example for a local walkthrough."""
    module = library()
    db = module.database(folder)
    try:
        people = [dict(id='sky',name='Sky Reed',context='Airplane builder',topics='Flying, Friends',
                       question='How did the first flight feel?',paused=False)]
        for src,party,rows in [
            ('Letters','sky@example.org',[('2019-03-01','direct','Someday I want to build my own airplane.'),
             ('2021-08-01','me','I will bring the spruce.')]),
            ('Workshop','sky-workshop',[('2025-08-02','direct','We have the spruce. Can you bring clamps instead?'),
             ('2025-08-03','me','I will bring the clamps on Saturday.'),
             ('2026-04-12','direct','The first flight went beautifully.')])
        ]:
            module.ingest(db,src,'fiction',[module.record(d,d,party,role,'Wing',text) for d,role,text in rows])
            module.service(db,dict(op='link',src=src,party=party,who='sky'),people)
        module.service(db,dict(op='setup',name='My assistant',style='Show me the earlier plan and what changed.',model='',terms='clamps tools'),people)
        source = module.service(db,dict(op='search',who='sky',text='first flight'),people)['hits'][0]
        note = dict(id='arc-'+source['ref'],day=source['stamp'],who='sky',via='Message',work='wing',kind='Memory',
                    words='Workshop · '+source['ref']+'\n'+source['excerpt'])
        project = dict(id='wing',title='First flight',next='Ask Sky about the first flight',place='Flight log',topics='Flying',
                       who=['sky'],due='',later='',done=False,mode='My next step')
        data = dict(format=1,space='personal',name='Fictional workshop',theme='Night',type='Book',people=people,
                    work=[project],notes=[note],pins=[],rest='',reminders=[],days=[],receipts=[])
        con = open_store(folder)
        try:
            with con:
                con.execute("INSERT INTO workspace VALUES('personal',1,?)",(json.dumps(data),))
        finally:
            con.close()
    finally:
        db.close()

def sample_review(folder):
    d=library('daily.py')
    db=d.open_db(folder)
    try:
        yesterday=(d.today()-d.dt.timedelta(days=1)).isoformat()
        d.h.ingest(db,'Workshop','fiction',[
            d.h.record('practice-1',yesterday,'sky-workshop','me','Saturday','I will bring the long ladder to the hangar.'),
            d.h.record('practice-2',d.today().isoformat(),'sky-workshop','direct','Saturday','We found a ladder. Can you bring the wrench instead?')])
        d.subscribe(db,folder,'Workshop')
    finally:
        db.close()
    d.cycle(folder)

def demonstrate(daily=False):
    with TemporaryDirectory(prefix='fictional-workshop-') as tmp:
        folder = Path(tmp)
        guided_example(folder)
        if daily:
            sample_review(folder)
        with local_server(folder) as server:
            server.page=server.page.replace(b'data-store="local"', b'data-store="local" data-example="yes"',1)
            print('Fictional example only. Changes are temporary. Do not add personal material.')
            print('Paste this address into an existing tab. Choose Library, then Sky Reed. Press Control+C here to finish.')
            print('http://'+server.address+server.key+'#personal',flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass

def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--folder", type=Path, help="Private, unsynced save directory")
    args.add_argument("--no-browser", action="store_true", help="Compatibility flag. Launch is always manual.")
    args.add_argument("--check", action="store_true", help="Test with temporary fictional data and exit.")
    args.add_argument("--personal", action="store_true", help="Open the personal workspace first")
    args.add_argument("--local-model", action="store_true", help="Allow reviewed excerpts to go to a local-only Ollama service")
    args.add_argument("--example",action="store_true",help="A temporary linked library with fictional records")
    args.add_argument("--daily-example",action="store_true",help="A fictional morning with a changed plan")
    opts = args.parse_args()
    if opts.example or opts.daily_example:
        if opts.check or opts.folder or opts.personal or opts.local_model:
            args.error("Run --example separately, without a personal folder or model.")
        demonstrate(opts.daily_example)
        return
    if opts.check:
        if opts.folder or opts.personal or opts.local_model:
            args.error("--check runs only in a temporary folder. Omit --folder and --personal.")
        check()
        return
    legacy = Path.home() / ".paper-plane-starter"
    default = Path.home() / ".secondbrain"
    if not opts.folder and not default.exists() and (legacy / "paper-plane.sqlite").is_file():
        default = legacy
    folder = (opts.folder or default).expanduser().resolve()
    print("Local unencrypted data folder:", folder)
    if not opts.folder and not folder.exists():
        if input("Create this private folder for your saves? [y/N] ").strip().lower() not in ("y", "yes"):
            return
    open_store(folder).close()
    if (ROOT/'daily.py').is_file():
        library('daily.py').background(folder)
    with local_server(folder) as server:
        if opts.local_model:
            print("Only use a trusted local Ollama service with cloud disabled. Review the excerpts before each request.")
            server.model_enabled = True
        url = "http://" + server.address + server.key + ("#personal" if opts.personal else "")
        print("Paste this private address into a tab you already have open on this device.")
        print("Keep this window open. Press Ctrl+C to quit. Keep the address out of chat.")
        print(url, flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    try:
        main()
    except PermissionError:
        raise SystemExit("Could not access the local folder or loopback port. Stop here. "
                         "No browser or account access is required.")
