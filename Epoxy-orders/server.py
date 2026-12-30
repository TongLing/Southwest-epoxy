"""Tiny order server: serves the folder and stores orders in SQLite (stdlib only).

Run:  python3 server.py   then open http://localhost:8000
"""
import base64
import json
import os
import re
import sqlite3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(ROOT, "orders.db")

FIELDS = ["customer_name", "customer_phone", "scheduled_date", "scheduled_time", "address",
          "garage_size", "square_foot", "require_sanding", "epoxy_color_index",
          "epoxy_color_name", "epoxy_color_code", "epoxy_color_status", "epoxy_color_path"]


def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con


def init():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS orders (
            order_number TEXT PRIMARY KEY,
            customer_name TEXT, customer_phone TEXT,
            scheduled_date TEXT, scheduled_time TEXT, address TEXT,
            garage_size TEXT, square_foot REAL, require_sanding INTEGER DEFAULT 0,
            photos_house BLOB, photos_house_mime TEXT,
            epoxy_color_index INTEGER, epoxy_color_name TEXT, epoxy_color_code TEXT,
            epoxy_color_status TEXT, epoxy_color_path TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP)""")


def row_json(r):
    d = {k: r[k] for k in r.keys() if k not in ("photos_house", "photos_house_mime")}
    d["require_sanding"] = bool(d["require_sanding"])
    d["photos_house"] = (f"/api/orders/{r['order_number']}/photo?v={r['updated_at']}"
                         if r["photos_house"] else "")
    return d


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def route(self):
        m = re.fullmatch(r"/api/orders(?:/([^/]+))?(/photo)?", urlparse(self.path).path)
        return (unquote(m.group(1)) if m and m.group(1) else None, bool(m and m.group(2))) if m else None

    def do_GET(self):
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/create")
            self.end_headers()
            return
        if path in ("/create", "/edit", "/search", "/orders", "/view"):
            self.path = "/index.html"
        if urlparse(self.path).path == "/api/next-order-number":
            with db() as con:
                nums = [int(x[0]) for x in con.execute("SELECT order_number FROM orders") if re.fullmatch(r"2026\d+", x[0])]
            return self.send_json({"order_number": str(max(nums) + 1 if nums else 2026001)})
        r = self.route()
        if r is None:
            if urlparse(self.path).path.startswith("/orders.db"):
                return self.send_error(404)
            return super().do_GET()
        num, photo = r
        with db() as con:
            if num is None:
                rows = con.execute("SELECT * FROM orders ORDER BY order_number").fetchall()
                return self.send_json([row_json(x) for x in rows])
            row = con.execute("SELECT * FROM orders WHERE order_number=?", (num,)).fetchone()
        if not row:
            return self.send_error(404)
        if not photo:
            return self.send_json(row_json(row))
        if not row["photos_house"]:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", row["photos_house_mime"] or "image/jpeg")
        self.send_header("Content-Length", str(len(row["photos_house"])))
        self.end_headers()
        self.wfile.write(row["photos_house"])

    def do_POST(self):
        if self.route() != (None, False):
            return self.send_error(404)
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            num = str(data["order_number"]).strip()
            if not num:
                raise ValueError("order_number required")
            vals = [data.get(f) for f in FIELDS]
            vals[FIELDS.index("require_sanding")] = 1 if data.get("require_sanding") else 0
            sf = data.get("square_foot")
            vals[FIELDS.index("square_foot")] = float(sf) if sf not in (None, "") else None
        except (KeyError, ValueError, TypeError, json.JSONDecodeError) as e:
            return self.send_json({"error": str(e)}, 400)

        photo = data.get("photos_house_data")  # data URL when a new photo is uploaded
        with db() as con:
            con.execute(
                f"INSERT INTO orders (order_number,{','.join(FIELDS)}) VALUES (?{',?' * len(FIELDS)}) "
                f"ON CONFLICT(order_number) DO UPDATE SET "
                + ",".join(f"{f}=excluded.{f}" for f in FIELDS) + ",updated_at=CURRENT_TIMESTAMP",
                [num] + vals)
            if photo == "":
                con.execute("UPDATE orders SET photos_house=NULL, photos_house_mime=NULL WHERE order_number=?", (num,))
            elif photo:
                m = re.fullmatch(r"data:(image/[\w.+-]+);base64,(.+)", photo, re.S)
                if not m:
                    return self.send_json({"error": "bad image"}, 400)
                con.execute("UPDATE orders SET photos_house=?, photos_house_mime=? WHERE order_number=?",
                            (base64.b64decode(m.group(2)), m.group(1), num))
            row = con.execute("SELECT * FROM orders WHERE order_number=?", (num,)).fetchone()
        self.send_json(row_json(row))

    def do_DELETE(self):
        r = self.route()
        if not r or r[0] is None:
            return self.send_error(404)
        with db() as con:
            con.execute("DELETE FROM orders WHERE order_number=?", (r[0],))
        self.send_json({"ok": True})


if __name__ == "__main__":
    init()
    print("Serving on http://localhost:8000  (db: orders.db)")
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
