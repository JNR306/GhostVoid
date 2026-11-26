#!/usr/bin/env python3
import urllib.request

env = dict(line.strip().split("=", 1) for line in open("/etc/mc-config.env") if "=" in line)
env = {k: v.strip('"') for k, v in env.items()}

sid = open("/var/lib/cloud/data/instance-id").read().strip()
url = "https://" + "api-hetzner-cloud".replace("-", ".") + f"/v1/servers/{sid}"

req = urllib.request.Request(url, headers={"Authorization": f"Bearer {env['HCLOUD_TOKEN']}"}, method="DELETE")
urllib.request.urlopen(req, timeout=10)
