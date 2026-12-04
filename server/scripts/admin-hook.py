#!/usr/bin/env python3
import json
import re
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer

env = dict(
    line.strip().split("=", 1)
    for line in open("/etc/mc-config.env")
    if "=" in line
)
ADMIN_PIN = env.get("ADMIN_PIN", "").strip('"')
WL_PATH = "/mnt/minecraft/whitelist.json"

class Handler(BaseHTTPRequestHandler):
    def auth(self):
        if self.headers.get("X-Pin") != ADMIN_PIN:
            self.send_response(401)
            self.end_headers()
            return False
        return True

    def send_json(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def get_online_players(self):
        result = subprocess.run(
            ["docker", "exec", "mc-server", "rcon-cli", "list"],
            capture_output=True,
            text=True,
            check=True,
            timeout=3,
        )

        output = f"{result.stdout}\n{result.stderr}"

        match = re.search(
            r"There are\s+(\d+)\s+of a max of\s+(\d+)\s+players online:?\s*(.*)",
            output,
            re.IGNORECASE | re.DOTALL,
        )

        if not match:
            raise RuntimeError("Unexpected response from Minecraft list command")

        return {
            "playerCount": int(match.group(1)),
            "maxPlayers": int(match.group(2)),
            "players": [
                name.strip()
                for name in match.group(3).split(",")
                if name.strip()
            ],
        }

    def do_GET(self):
        if not self.auth():
            return

        if self.path == "/whitelist":
            try:
                players = [
                    player["name"]
                    for player in json.load(open(WL_PATH))
                ]
            except Exception:
                players = []

            self.send_json(200, {"whitelist": players})
            return

        if self.path == "/players":
            try:
                self.send_json(200, self.get_online_players())
            except Exception:
                self.send_json(503, {
                    "error": "Spielerliste nicht verfügbar"
                })
            return

        self.send_response(404)
        self.end_headers()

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

            if action in ("add", "remove") and re.match(
                r"^[a-zA-Z0-9_]{3,16}$", player
            ):
                subprocess.run(
                    [
                        "docker", "exec", "mc-server",
                        "rcon-cli", "whitelist", action, player
                    ],
                    check=False,
                )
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
