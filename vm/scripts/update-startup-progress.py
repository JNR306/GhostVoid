#!/usr/bin/env python3

import json
import shlex
import sys
import time

from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


METADATA_URL = (
    "http://169.254.169.254/hetzner/v1/metadata/instance-id"
)

HETZNER_API = "https://api.hetzner.cloud/v1"

VALID_STEPS = {
    "preparation",
    "setup",
    "server",
}


def read_config():
    values = {}

    with open("/etc/mc-config.env", encoding="utf-8") as config_file:
        for raw_line in config_file:
            line = raw_line.strip()

            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            parsed = shlex.split(value, comments=False, posix=True)

            values[key.strip()] = parsed[0] if parsed else ""

    return values


def read_instance_id():
    with urlopen(METADATA_URL, timeout=3) as response:
        instance_id = response.read().decode("utf-8").strip()

    if not instance_id.isdigit():
        raise ValueError("Invalid Hetzner instance ID")

    return instance_id


def request_json(url, token, method="GET", payload=None):
    body = (
        None
        if payload is None
        else json.dumps(payload).encode("utf-8")
    )

    request = Request(
        url,
        data=body,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )

    with urlopen(request, timeout=5) as response:
        raw = response.read()
        return json.loads(raw) if raw else {}


def update_progress(progress, step):
    if not 0 <= progress <= 99:
        raise ValueError("Progress must be between 0 and 99")

    if step not in VALID_STEPS:
        raise ValueError("Invalid startup step")

    config = read_config()
    token = config.get("HCLOUD_TOKEN", "")

    if not token:
        raise ValueError("HCLOUD_TOKEN is missing")

    instance_id = read_instance_id()
    server_url = f"{HETZNER_API}/servers/{instance_id}"

    current = request_json(server_url, token)
    server = current.get("server")

    if not isinstance(server, dict):
        raise ValueError("Hetzner API returned no server")

    labels = server.get("labels")

    if not isinstance(labels, dict):
        labels = {}
    else:
        labels = dict(labels)

    labels.update({
        "app": "minecraft",
        "startup-progress": str(progress),
        "startup-step": step,
    })

    request_json(
        server_url,
        token,
        method="PUT",
        payload={"labels": labels},
    )


def main():
    if len(sys.argv) != 3:
        return 0

    try:
        progress = int(sys.argv[1])
        step = sys.argv[2]

        last_error = None

        for attempt in range(3):
            try:
                update_progress(progress, step)
                return 0

            except (
                HTTPError,
                URLError,
                TimeoutError,
                OSError,
                ValueError,
            ) as error:
                last_error = error

                if attempt < 2:
                    time.sleep(1)

        print(
            f"Could not update startup progress: {last_error}",
            file=sys.stderr,
        )

    except Exception as error:
        print(
            f"Invalid startup progress update: {error}",
            file=sys.stderr,
        )

    # Progress reporting must never abort VM provisioning.
    return 0


if __name__ == "__main__":
    raise SystemExit(main())