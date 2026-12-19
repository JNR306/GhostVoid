#!/usr/bin/env python3
import json
import time
import urllib.request

env = dict(line.strip().split("=", 1) for line in open("/etc/mc-config.env") if "=" in line)
env = {k: v.strip('"') for k, v in env.items()}

sid = open("/var/lib/cloud/data/instance-id").read().strip()
volume_id = env["VOLUME_ID"]
token = env["HCLOUD_TOKEN"]
base = "https://" + "api-hetzner-cloud".replace("-", ".") + "/v1"


def api(path, method="GET"):
    req = urllib.request.Request(
        base + path,
        headers={"Authorization": f"Bearer {token}"},
        method=method,
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        return json.load(response)


volume = api(f"/volumes/{volume_id}")["volume"]
server = volume.get("server")
attached_id = server.get("id") if isinstance(server, dict) else server

if attached_id is not None and str(attached_id) != sid:
    raise RuntimeError(f"Volume is attached to another server: {attached_id}")

actions = api(f"/volumes/{volume_id}/actions?status=running&per_page=50").get("actions", [])
action_ids = [a["id"] for a in actions if a.get("command") == "detach_volume"]

if attached_id is not None and not action_ids:
    action_ids.append(api(f"/volumes/{volume_id}/actions/detach", "POST")["action"]["id"])

for action_id in action_ids:
    deadline = time.monotonic() + 180

    while True:
        action = api(f"/actions/{action_id}")["action"]

        if action["status"] == "success":
            break
        if action["status"] == "error":
            raise RuntimeError(f"Volume detach failed: {action.get('error')}")
        if action["status"] != "running" or time.monotonic() >= deadline:
            raise RuntimeError(f"Volume detach action {action_id} did not complete")

        time.sleep(3)

if api(f"/volumes/{volume_id}")["volume"].get("server") is not None:
    raise RuntimeError("Volume is still attached. Server will not be deleted.")

url = base + f"/servers/{sid}"
req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"}, method="DELETE")
urllib.request.urlopen(req, timeout=10).close()