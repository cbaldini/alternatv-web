#!/usr/bin/env python3
import base64
import hashlib
import hmac
import json
import mimetypes
import os
import secrets
import sqlite3
import threading
import time
from http import HTTPStatus
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)
DB_PATH = DATA_DIR / "alternatv.sqlite3"
SECRET_FILE = DATA_DIR / "jwt_secret"

if os.environ.get("ALTERNATV_JWT_SECRET"):
    JWT_SECRET = os.environ["ALTERNATV_JWT_SECRET"].encode("utf-8")
else:
    if not SECRET_FILE.exists():
        SECRET_FILE.write_text(secrets.token_hex(32), encoding="utf-8")
        os.chmod(SECRET_FILE, 0o600)
    JWT_SECRET = SECRET_FILE.read_text(encoding="utf-8").strip().encode("utf-8")

MAX_BODY = 32 * 1024
subscribers = set()
subscribers_lock = threading.Lock()


def db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    with db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                nickname TEXT NOT NULL,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id)
            );
            CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC);
        """)


def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def b64url_decode(value):
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 600_000)
    return "pbkdf2_sha256$600000$%s$%s" % (b64url(salt), b64url(digest))


def password_verify(password, encoded):
    try:
        algorithm, rounds, salt, digest = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), b64url_decode(salt), int(rounds)
        )
        return hmac.compare_digest(candidate, b64url_decode(digest))
    except Exception:
        return False


def create_token(user_id, nickname):
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = b64url(json.dumps({
        "sub": str(user_id),
        "nickname": nickname,
        "exp": int(time.time()) + 30 * 24 * 60 * 60,
    }, separators=(",", ":")).encode())
    unsigned = header + "." + payload
    signature = b64url(hmac.new(JWT_SECRET, unsigned.encode("ascii"), hashlib.sha256).digest())
    return unsigned + "." + signature


def verify_token(token):
    try:
        header, payload, signature = token.split(".")
        unsigned = header + "." + payload
        expected = b64url(hmac.new(JWT_SECRET, unsigned.encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected):
            return None
        data = json.loads(b64url_decode(payload))
        if int(data["exp"]) < int(time.time()):
            return None
        return data
    except Exception:
        return None


def get_bearer(handler):
    authorization = handler.headers.get("Authorization", "")
    if authorization.startswith("Bearer "):
        return verify_token(authorization[7:].strip())
    return None


def publish(message):
    with subscribers_lock:
        subscribers_copy = list(subscribers)
    for queue in subscribers_copy:
        queue.put_nowait(message)


class ChatHandler(BaseHTTPRequestHandler):
    server_version = "AlternaTVChat/1.0"

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY:
            raise ValueError("Invalid body")
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/chat/messages":
            self.get_messages()
            return
        if path == "/api/chat/stream":
            self.stream_messages()
            return
        if path == "/api/auth/me":
            self.auth_me()
            return
        self.serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/auth/register":
            self.register()
        elif path == "/api/auth/login":
            self.login()
        elif path == "/api/chat/messages":
            self.post_message()
        else:
            self.send_json(404, {"error": "No encontrado"})

    def auth_me(self):
        claims = get_bearer(self)
        if not claims:
            self.send_json(401, {"error": "Sesión no válida"})
            return
        with db() as conn:
            user = conn.execute(
                "SELECT id, first_name, last_name, nickname, email FROM users WHERE id = ?",
                (int(claims["sub"]),),
            ).fetchone()
        if not user:
            self.send_json(401, {"error": "Sesión no válida"})
            return
        self.send_json(200, {"user": dict(user)})

    def register(self):
        try:
            data = self.read_json()
            first_name = str(data.get("first_name", "")).strip()
            last_name = str(data.get("last_name", "")).strip()
            nickname = str(data.get("nickname", "")).strip()
            email = str(data.get("email", "")).strip().lower()
            password = str(data.get("password", ""))
        except Exception:
            self.send_json(400, {"error": "Datos inválidos"})
            return
        if not (first_name and last_name and nickname and email and password):
            self.send_json(400, {"error": "Completá todos los campos"})
            return
        if len(nickname) < 3 or len(nickname) > 24 or not nickname.replace("_", "").replace("-", "").isalnum():
            self.send_json(400, {"error": "El nickname debe tener 3–24 caracteres y usar letras, números, - o _"})
            return
        if len(password) < 8:
            self.send_json(400, {"error": "La contraseña debe tener al menos 8 caracteres"})
            return
        if "@" not in email or "." not in email:
            self.send_json(400, {"error": "Ingresá un mail válido"})
            return
        try:
            with db() as conn:
                cursor = conn.execute(
                    """INSERT INTO users (first_name, last_name, nickname, email, password_hash)
                       VALUES (?, ?, ?, ?, ?)""",
                    (first_name, last_name, nickname, email, password_hash(password)),
                )
                user_id = cursor.lastrowid
        except sqlite3.IntegrityError:
            self.send_json(409, {"error": "El nickname o el mail ya están registrados"})
            return
        self.send_json(201, {
            "token": create_token(user_id, nickname),
            "user": {"id": user_id, "first_name": first_name, "last_name": last_name,
                     "nickname": nickname, "email": email},
        })

    def login(self):
        try:
            data = self.read_json()
            login = str(data.get("login", "")).strip().lower()
            password = str(data.get("password", ""))
        except Exception:
            self.send_json(400, {"error": "Datos inválidos"})
            return
        with db() as conn:
            user = conn.execute(
                "SELECT * FROM users WHERE lower(nickname) = ? OR lower(email) = ?", (login, login)
            ).fetchone()
        if not user or not password_verify(password, user["password_hash"]):
            self.send_json(401, {"error": "Usuario o contraseña incorrectos"})
            return
        public = {key: user[key] for key in ("id", "first_name", "last_name", "nickname", "email")}
        self.send_json(200, {"token": create_token(user["id"], user["nickname"]), "user": public})

    def get_messages(self):
        with db() as conn:
            rows = conn.execute(
                "SELECT id, nickname, body, created_at FROM messages ORDER BY id DESC LIMIT 50"
            ).fetchall()
        self.send_json(200, {"messages": [dict(row) for row in reversed(rows)]})

    def post_message(self):
        claims = get_bearer(self)
        try:
            data = self.read_json()
            body = str(data.get("body", "")).strip()
        except Exception:
            self.send_json(400, {"error": "Mensaje inválido"})
            return
        if not body:
            self.send_json(400, {"error": "Escribí un mensaje"})
            return
        if len(body) > 500:
            self.send_json(400, {"error": "El mensaje es demasiado largo"})
            return
        nickname = "Invitado"
        user_id = None
        if claims:
            nickname = claims["nickname"]
            user_id = int(claims["sub"])
        else:
            guest = str(data.get("nickname", "")).strip()
            if guest and len(guest) <= 24:
                nickname = guest[:24]
        with db() as conn:
            cursor = conn.execute(
                "INSERT INTO messages (user_id, nickname, body) VALUES (?, ?, ?)",
                (user_id, nickname, body),
            )
            message_id = cursor.lastrowid
            message = conn.execute(
                "SELECT id, nickname, body, created_at FROM messages WHERE id = ?", (message_id,)
            ).fetchone()
        payload = dict(message)
        publish(payload)
        self.send_json(201, {"message": payload})

    def stream_messages(self):
        queue = __import__("queue").Queue(maxsize=100)
        with subscribers_lock:
            subscribers.add(queue)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            while True:
                try:
                    message = queue.get(timeout=15)
                    data = json.dumps(message, ensure_ascii=False)
                    self.wfile.write(("data: " + data + "\n\n").encode("utf-8"))
                    self.wfile.flush()
                except __import__("queue").Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            with subscribers_lock:
                subscribers.discard(queue)

    def serve_static(self, path):
        if path == "/":
            path = "/index.html"
        relative = path.lstrip("/")
        if relative.startswith("data/") or relative == "server.py":
            self.send_error(404)
            return
        file_path = (ROOT / relative).resolve()
        if ROOT not in file_path.parents and file_path != ROOT:
            self.send_error(403)
            return
        if not file_path.is_file():
            self.send_error(404)
            return
        content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        body = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if file_path.suffix in (".html", ".css", ".js"):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    init_db()
    host = os.environ.get("ALTERNATV_HOST", "127.0.0.1")
    port = int(os.environ.get("ALTERNATV_PORT", "8765"))
    server = ThreadingHTTPServer((host, port), ChatHandler)
    print("AlternaTV server: http://%s:%d" % (host, port))
    server.serve_forever()
