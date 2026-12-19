#!/usr/bin/env python3
import json, re, subprocess, urllib.request

env = dict(line.strip().split("=", 1) for line in open("/etc/mc-config.env") if "=" in line)
env = {k: v.strip('"') for k, v in env.items()}

out_ip = subprocess.check_output(["ip", "-4", "addr", "show", "eth0"]).decode()
ip = re.search(r"inet (\d+\.\d+\.\d+\.\d+)", out_ip).group(1)

base = "https://" + "api-cloudflare-com".replace("-", ".") + f"/client/v4/zones/{env['CF_ZONE_ID']}/dns_records"
headers = {"Authorization": f"Bearer {env['CF_API_TOKEN']}", "Content-Type": "application/json"}

req = urllib.request.Request(f"{base}?type=A&name={env['CF_RECORD_NAME']}", headers=headers)
records = json.loads(urllib.request.urlopen(req, timeout=5).read().decode()).get("result", [])

payload = json.dumps({
    "type": "A",
    "name": env["CF_RECORD_NAME"],
    "content": ip,
    "ttl": 60,
    "proxied": False,
}).encode()

if records:
    rec_id = next(iter(records))["id"]
    req = urllib.request.Request(f"{base}/{rec_id}", data=payload, headers=headers, method="PUT")
else:
    req = urllib.request.Request(base, data=payload, headers=headers, method="POST")

urllib.request.urlopen(req, timeout=5)
