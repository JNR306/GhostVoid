#!/usr/bin/env python3
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer

env = dict(line.strip().split("=", 1) for line in open("/etc/mc-config.env") if "=" in line)
ADMIN_PIN = env.get("ADMIN_PIN", "").strip('"')

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/stop" or self.headers.get("X-Pin") != ADMIN_PIN:
            self.send_response(401)
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        subprocess.Popen(["docker", "stop", "mc-server"])

    def log_message(self, *args):
        pass

HTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
