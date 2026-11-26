#!/usr/bin/env python3
import json, re, subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer

env = dict(line.strip().split("=", 1) for line in open("/etc/mc-config.env") if "=" in line)
ADMIN_PIN = env.get("ADMIN_PIN", "").strip('"')
WL_PATH = "/mnt/minecraft/whitelist.json"

class Handler(BaseHTTPRequestHandler):
    def auth(self):
        if self.headers.get("X-Pin") != ADMIN_PIN:
            self.send_response(401)
            self.end_headers()
            return False
        return True

    def do_GET(self):
        if not self.auth() or self.path != "/whitelist":
            return
        try:
            players = [p["name"] for p in json.load(open(WL_PATH))]
        except Exception:
            players = []
        body = json.dumps({"whitelist": players}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if not self.auth():
            return
        if self.path == "/stop":
            self.send_response(200)
            self.end_headers()
            subprocess.Popen(["docker", "stop", "mc-server"])
            return

        if self.path == "/whitelist":
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or "{}")
            action, player = data.get("action"), data.get("player", "")
            if action in ("add", "remove") and re.match(r"^[a-zA-Z0-9_]{3,16}$", player):
                subprocess.run(["docker", "exec", "mc-server", "rcon-cli", "whitelist", action, player], check=False)
                self.send_response(200)
            else:
                self.send_response(400)
            self.end_headers()
            return

        self.send_response(404)
        self.end_headers()

    def log_message(self, *args):
        pass

HTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
