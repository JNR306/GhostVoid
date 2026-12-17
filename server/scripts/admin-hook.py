#!/usr/bin/env python3
import json
import os
import re
import shutil
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

with open("/etc/mc-config.env", encoding="utf-8") as file:
    env = dict(
        line.strip().split("=", 1)
        for line in file
        if "=" in line
    )

ADMIN_PIN = env.get("ADMIN_PIN", "").strip('"')
WL_PATH = "/mnt/minecraft/whitelist.json"
VOLUME_PATH = "/mnt/minecraft"
AUTOSTOP_SKIP_PATH = os.path.join(VOLUME_PATH, ".skip-stop")
FLOODGATE_CONFIG_PATH = "/mnt/minecraft/plugins/floodgate/config.yml"

JAVA_NAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,16}$")
BEDROCK_NAME_RE = re.compile(r"^[a-zA-Z0-9_ .#'-]{3,16}$")
FLOODGATE_UUID_RE = re.compile(
    r"^00000000-0000-0000-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)


def is_floodgate_uuid(uuid):
    return bool(FLOODGATE_UUID_RE.fullmatch(str(uuid)))


def get_floodgate_prefix():
    try:
        with open(FLOODGATE_CONFIG_PATH, encoding="utf-8") as file:
            for line in file:
                if re.match(r"^\s*username-prefix\s*:", line):
                    value = line.split(":", 1)[1].split("#", 1)[0].strip()

                    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                        value = value[1:-1]

                    return value
    except Exception:
        pass

    return "."


def read_whitelist_file():
    with open(WL_PATH, encoding="utf-8") as file:
        entries = json.load(file)

    if not isinstance(entries, list):
        raise RuntimeError("Ungültige whitelist.json")

    return entries


def save_whitelist_file(entries):
    fd, temp_path = tempfile.mkstemp(dir=os.path.dirname(WL_PATH))

    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(entries, file, indent=2)
            file.write("\n")

        os.chown(temp_path, 1000, 1000)
        os.chmod(temp_path, 0o644)
        os.replace(temp_path, WL_PATH)
    except Exception:
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise


def get_whitelist_entries():
    try:
        entries = read_whitelist_file()
    except Exception:
        return []

    prefix = get_floodgate_prefix()
    whitelist = []

    for player in entries:
        name = str(player.get("name", ""))
        uuid = str(player.get("uuid", ""))

        if not name or not uuid:
            continue

        bedrock = is_floodgate_uuid(uuid)

        if bedrock and prefix and name.startswith(prefix):
            name = name[len(prefix):]

        whitelist.append({
            "name": name,
            "type": "bedrock" if bedrock else "java",
            "uuid": uuid,
        })

    return whitelist


def normalize_name(name):
    return name.replace(" ", "_").casefold()


def get_volume_usage():
    if not os.path.ismount(VOLUME_PATH):
        raise RuntimeError("Das persistente Volume ist nicht gemountet")

    usage = shutil.disk_usage(VOLUME_PATH)

    if usage.total <= 0:
        raise RuntimeError("Ungültige Volume-Größe")

    return {
        "totalBytes": usage.total,
        "usedBytes": usage.used,
        "freeBytes": usage.free,
        "percentUsed": round(usage.used / usage.total * 100, 1),
    }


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
        if self.path == "/health" and self.client_address[0] in ("127.0.0.1", "::1"):
            self.send_json(200, {"ok": True})
            return

        if not self.auth():
            return

        if self.path == "/whitelist":
            self.send_json(200, {"whitelist": get_whitelist_entries()})
            return

        if self.path == "/players":
            try:
                self.send_json(200, self.get_online_players())
            except Exception:
                self.send_json(503, {
                    "error": "Spielerliste nicht verfügbar"
                })
            return

        if self.path == "/storage":
            try:
                self.send_json(200, get_volume_usage())
            except Exception:
                self.send_json(503, {
                    "error": "Volume-Speicherbelegung nicht verfügbar"
                })
            return

        if self.path == "/autostop":
            if not os.path.ismount(VOLUME_PATH):
                self.send_json(503, {
                    "error": "Persistentes Volume ist nicht gemountet"
                })
                return

            self.send_json(200, {
                "skipStop": os.path.exists(AUTOSTOP_SKIP_PATH)
            })
            return

        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if not self.auth():
            return

        if self.path == "/autostop":
            if not os.path.ismount(VOLUME_PATH):
                self.send_json(503, {
                    "error": "Persistentes Volume ist nicht gemountet"
                })
                return

            try:
                length = int(self.headers.get("Content-Length", 0))
                data = json.loads(self.rfile.read(length) or b"{}")
            except Exception:
                self.send_json(400, {"error": "Ungültige Eingabe"})
                return

            skip_stop = data.get("skipStop")

            if not isinstance(skip_stop, bool):
                self.send_json(400, {"error": "Ungültiger Auto-Stop-Status"})
                return

            try:
                if skip_stop:
                    with open(AUTOSTOP_SKIP_PATH, "a", encoding="utf-8"):
                        pass
                elif os.path.exists(AUTOSTOP_SKIP_PATH):
                    os.remove(AUTOSTOP_SKIP_PATH)

                self.send_json(200, {
                    "skipStop": os.path.exists(AUTOSTOP_SKIP_PATH)
                })
            except Exception:
                self.send_json(503, {
                    "error": "Auto-Stop-Einstellung konnte nicht geändert werden"
                })
            return

        if self.path == "/stop":
            self.send_response(200)
            self.end_headers()
            subprocess.Popen(["docker", "stop", "--time", "120", "mc-server"])
            return

        if self.path == "/whitelist":
            try:
                length = int(self.headers.get("Content-Length", 0))
                data = json.loads(self.rfile.read(length) or b"{}")
            except Exception:
                self.send_json(400, {"error": "Ungültige Eingabe"})
                return

            action = data.get("action")
            player = data.get("player", "")
            player_type = data.get("type", "java")

            if not isinstance(player, str):
                self.send_json(400, {"error": "Ungültiger Spielername"})
                return

            player = player.strip()

            if action not in ("add", "remove") or player_type not in ("java", "bedrock"):
                self.send_json(400, {"error": "Ungültige Aktion oder Plattform"})
                return

            if player_type == "bedrock" and action == "remove":
                if not is_floodgate_uuid(player):
                    self.send_json(400, {"error": "Ungültige Floodgate-UUID"})
                    return

                try:
                    entries = read_whitelist_file()
                    remaining = [
                        entry for entry in entries
                        if str(entry.get("uuid", "")).lower() != player.lower()
                    ]

                    if len(remaining) != len(entries):
                        save_whitelist_file(remaining)

                    result = subprocess.run(
                        ["docker", "exec", "mc-server", "rcon-cli", "whitelist", "reload"],
                        capture_output=True,
                        text=True,
                        timeout=8,
                    )

                    if result.returncode != 0:
                        raise RuntimeError(
                            result.stderr.strip() or "Whitelist konnte nicht neu geladen werden"
                        )

                except Exception as error:
                    self.send_json(503, {"error": str(error)})
                    return

                self.send_json(200, {"ok": True})
                return

            if player_type == "java":
                valid = bool(JAVA_NAME_RE.fullmatch(player))
                command = "whitelist"
            else:
                valid = bool(
                    BEDROCK_NAME_RE.fullmatch(player)
                    or is_floodgate_uuid(player)
                )
                command = "fwhitelist"

            if not valid:
                self.send_json(400, {"error": "Ungültiger Spielername"})
                return

            command_player = player
            if " " in player:
                command_player = f'"{player}"'

            try:
                result = subprocess.run(
                    [
                        "docker", "exec", "mc-server",
                        "rcon-cli", command, action, command_player
                    ],
                    capture_output=True,
                    text=True,
                    timeout=8,
                )
            except subprocess.TimeoutExpired:
                self.send_json(503, {"error": "Minecraft hat nicht rechtzeitig geantwortet"})
                return
            except Exception:
                self.send_json(503, {"error": "Whitelist-Befehl konnte nicht ausgeführt werden"})
                return

            if result.returncode != 0:
                self.send_json(400, {
                    "error": result.stderr.strip() or "Whitelist-Befehl fehlgeschlagen"
                })
                return

            try:
                whitelist = get_whitelist_entries()
                name = normalize_name(player)

                found = any(
                    entry["type"] == player_type
                    and (
                        entry["uuid"].lower() == player.lower()
                        if is_floodgate_uuid(player)
                        else normalize_name(entry["name"]) == name
                    )
                    for entry in whitelist
                )

                if action == "add" and not found:
                    self.send_json(400, {
                        "error": result.stdout.strip()
                        or "Spieler wurde nicht zur Whitelist hinzugefügt"
                    })
                    return

                if action == "remove" and found:
                    self.send_json(400, {
                        "error": result.stdout.strip()
                        or "Spieler ist weiterhin auf der Whitelist"
                    })
                    return

            except Exception:
                self.send_json(503, {"error": "Whitelist konnte nicht überprüft werden"})
                return

            self.send_json(200, {"ok": True})
            return

        self.send_response(404)
        self.end_headers()

    def log_message(self, *args):
        pass


class AdminHookServer(ThreadingHTTPServer):
    daemon_threads = True


AdminHookServer(("0.0.0.0", 8080), Handler).serve_forever()
