import { MC_CONFIG } from "./config";

export interface McEnv {
  APP_PIN: string;
  HCLOUD_TOKEN: string;
  CF_API_TOKEN: string;
  CF_ZONE_ID: string;
  CF_RECORD_NAME: string;
  VOLUME_ID: string;
}

export function buildCloudInit(env: McEnv): string {
  return [
    "#cloud-config",
    "package_update: true",
    "packages:",
    "  - docker.io",
    "write_files:",
    "  - path: /etc/mc-config.env",
    "    permissions: '0600'",
    "    content: |",
    `      HCLOUD_TOKEN="${env.HCLOUD_TOKEN}"`,
    `      CF_API_TOKEN="${env.CF_API_TOKEN}"`,
    `      CF_ZONE_ID="${env.CF_ZONE_ID}"`,
    `      CF_RECORD_NAME="${env.CF_RECORD_NAME}"`,
    `      VOLUME_ID="${env.VOLUME_ID}"`,
    "  - path: /usr/local/bin/update-dns.py",
    "    permissions: '0755'",
    "    content: |",
    "      #!/usr/bin/env python3",
    "      import json, re, subprocess, urllib.request",
    "      env = dict(line.strip().split('=', 1) for line in open('/etc/mc-config.env') if '=' in line)",
    "      env = {k: v.strip('\"') for k, v in env.items()}",
    "      out_ip = subprocess.check_output(['ip', '-4', 'addr', 'show', 'eth0']).decode()",
    "      ip = re.search(r'inet (\\d+\\.\\d+\\.\\d+\\.\\d+)', out_ip).group(1)",
    "      base = 'https://' + 'api-cloudflare-com'.replace('-', '.') + f'/client/v4/zones/{env[\"CF_ZONE_ID\"]}/dns_records'",
    "      headers = {'Authorization': f'Bearer {env[\"CF_API_TOKEN\"]}', 'Content-Type': 'application/json'}",
    "      req = urllib.request.Request(f'{base}?type=A&name={env[\"CF_RECORD_NAME\"]}', headers=headers)",
    "      records = json.loads(urllib.request.urlopen(req, timeout=5).read().decode()).get('result', [])",
    "      payload = json.dumps({'type': 'A', 'name': env['CF_RECORD_NAME'], 'content': ip, 'ttl': 60, 'proxied': False}).encode()",
    "      if records:",
    "          req = urllib.request.Request(f'{base}/{next(iter(records))[\"id\"]}', data=payload, headers=headers, method='PUT')",
    "      else:",
    "          req = urllib.request.Request(base, data=payload, headers=headers, method='POST')",
    "      urllib.request.urlopen(req, timeout=5)",
    "  - path: /usr/local/bin/destroy-self.py",
    "    permissions: '0755'",
    "    content: |",
    "      #!/usr/bin/env python3",
    "      import urllib.request",
    "      env = dict(line.strip().split('=', 1) for line in open('/etc/mc-config.env') if '=' in line)",
    "      env = {k: v.strip('\"') for k, v in env.items()}",
    "      sid = open('/var/lib/cloud/data/instance-id').read().strip()",
    "      url = 'https://' + 'api-hetzner-cloud'.replace('-', '.') + f'/v1/servers/{sid}'",
    "      req = urllib.request.Request(url, headers={'Authorization': f'Bearer {env[\"HCLOUD_TOKEN\"]}'}, method='DELETE')",
    "      urllib.request.urlopen(req, timeout=10)",
    "  - path: /usr/local/bin/start-mc.sh",
    "    permissions: '0755'",
    "    content: |",
    "      #!/bin/bash",
    "      set -euo pipefail",
    "      source /etc/mc-config.env",
    "      mkdir -p /mnt/minecraft",
    '      mountpoint -q /mnt/minecraft || mount -o discard,defaults "/dev/disk/by-id/scsi-0HC_Volume_${VOLUME_ID}" /mnt/minecraft',
    "      chown -R 1000:1000 /mnt/minecraft",
    "      systemctl enable --now docker",
    "      python3 /usr/local/bin/update-dns.py",
    `      docker run --rm --name mc-server -p 25565:25565 -v /mnt/minecraft:/data -e EULA=TRUE -e TYPE=PAPER -e VERSION=${MC_CONFIG.MC_VERSION} -e MEMORY=${MC_CONFIG.MC_MEMORY} -e OPS=${MC_CONFIG.MC_OPS} -e ENABLE_WHITELIST=TRUE -e WHITELIST=${MC_CONFIG.MC_WHITELIST} -e ENABLE_AUTOSTOP=TRUE -e AUTOSTOP_TIMEOUT_INIT=${MC_CONFIG.AUTOSTOP_INIT} -e AUTOSTOP_TIMEOUT_EST=${MC_CONFIG.AUTOSTOP_EST} itzg/minecraft-server:java21`,
    "      sync && umount /mnt/minecraft && python3 /usr/local/bin/destroy-self.py",
    "runcmd:",
    "  - nohup /usr/local/bin/start-mc.sh > /var/log/mc-lifecycle.log 2>&1 &",
  ].join("\n");
}
