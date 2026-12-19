import { MC_DEFAULTS } from "../config";

export interface McEnv {
  APP_PIN: string;
  ADMIN_PIN: string;
  HCLOUD_TOKEN: string;
  CF_API_TOKEN: string;
  CF_ZONE_ID: string;
  CF_RECORD_NAME: string;
  VOLUME_ID: string;
  SSH_KEYS?: string;
  MC_OPS?: string;
  MC_WHITELIST?: string;
  MC_VERSION?: string;
  MC_MEMORY?: string;
  SERVER_TYPE?: string;
  LOCATION?: string;
  ENABLE_DOCS?: string;
  SERVER_START_AT?: string;
  OUTAGE_MODE?: string;
}

const MAX_CLOUD_INIT_BYTES = 28 * 1024;

const indent = (value: string) =>
  value
    .trim()
    .split("\n")
    .map((line) => `      ${line}`)
    .join("\n");

export function buildCloudInit(
  env: McEnv,
  vmReleaseUrl: string,
): string {
  const releaseUrl = new URL(vmReleaseUrl);

  if (releaseUrl.protocol !== "https:") {
    throw new Error("Die VM-Release-URL muss HTTPS verwenden.");
  }

  const envFile = [
    `ADMIN_PIN="${env.ADMIN_PIN}"`,
    `HCLOUD_TOKEN="${env.HCLOUD_TOKEN}"`,
    `CF_API_TOKEN="${env.CF_API_TOKEN}"`,
    `CF_ZONE_ID="${env.CF_ZONE_ID}"`,
    `CF_RECORD_NAME="${env.CF_RECORD_NAME}"`,
    `VOLUME_ID="${env.VOLUME_ID}"`,
    `MC_VERSION="${env.MC_VERSION || MC_DEFAULTS.MC_VERSION}"`,
    `MC_MEMORY="${env.MC_MEMORY || MC_DEFAULTS.MC_MEMORY}"`,
    `MC_OPS="${env.MC_OPS || ""}"`,
    `MC_WHITELIST="${env.MC_WHITELIST || env.MC_OPS || ""}"`,
    `AUTOSTOP_INIT="${MC_DEFAULTS.AUTOSTOP_INIT}"`,
    `AUTOSTOP_EST="${MC_DEFAULTS.AUTOSTOP_EST}"`,
    `ENABLE_DOCS="${env.ENABLE_DOCS || "false"}"`,
  ].join("\n");

  const yamlReleaseUrl = JSON.stringify(vmReleaseUrl);

  const cloudInit = `#cloud-config

write_files:
  - path: /etc/mc-config.env
    owner: root:root
    permissions: '0600'
    content: |
${indent(envFile)}

runcmd:
  - [apt-get, update]

  - [/usr/local/bin/update-startup-progress.py, "15", "preparation"]

  - [apt-get, install, -y, ca-certificates, curl, python3]

  - [/usr/local/bin/update-startup-progress.py, "25", "preparation"]

  - [mkdir, -p, /opt/ghostvoid-vm]

  - [curl, -fsSL, --retry, "5", --retry-delay, "2", ${yamlReleaseUrl}, -o, /tmp/ghostvoid-vm.tar.gz]

  - [/usr/local/bin/update-startup-progress.py, "42", "preparation"]

  - [tar, -tzf, /tmp/ghostvoid-vm.tar.gz]

  - [tar, -xzf, /tmp/ghostvoid-vm.tar.gz, -C, /opt/ghostvoid-vm]

  - [install, -m, "0755", /opt/ghostvoid-vm/scripts/update-startup-progress.py, /usr/local/bin/update-startup-progress.py]

  - [/usr/local/bin/update-startup-progress.py, "50", "preparation"]

  - [curl, -fsSL, --retry, "5", --retry-delay, "2", https://deb.nodesource.com/setup_24.x, -o, /tmp/nodesource_setup.sh]

  - [/usr/local/bin/update-startup-progress.py, "54", "preparation"]

  - [bash, /tmp/nodesource_setup.sh]

  - [/usr/local/bin/update-startup-progress.py, "58", "preparation"]

  - [apt-get, install, -y, nodejs]

  - [/usr/local/bin/update-startup-progress.py, "62", "setup"]

  - [chown, -R, root:root, /opt/ghostvoid-vm]

  - [install, -m, "0755", /opt/ghostvoid-vm/scripts/start-mc.sh, /usr/local/bin/start-mc.sh]

  - [install, -m, "0755", /opt/ghostvoid-vm/scripts/update-dns.py, /usr/local/bin/update-dns.py]

  - [install, -m, "0755", /opt/ghostvoid-vm/scripts/destroy-self.py, /usr/local/bin/destroy-self.py]

  - [install, -m, "0644", /opt/ghostvoid-vm/systemd/minecraft-admin-hook.service, /etc/systemd/system/minecraft-admin-hook.service]

  - [install, -m, "0644", /opt/ghostvoid-vm/systemd/minecraft-admin-hook-health.service, /etc/systemd/system/minecraft-admin-hook-health.service]

  - [install, -m, "0644", /opt/ghostvoid-vm/systemd/minecraft-admin-hook-health.timer, /etc/systemd/system/minecraft-admin-hook-health.timer]

  - [install, -m, "0644", /opt/ghostvoid-vm/systemd/minecraft-admin-hook-restart.service, /etc/systemd/system/minecraft-admin-hook-restart.service]

  - [/usr/local/bin/update-startup-progress.py, "63", "setup"]

  - [systemctl, daemon-reload]

  - [/usr/local/bin/update-startup-progress.py, "64", "server"]

  - [systemctl, enable, --now, minecraft-admin-hook.service]

  - [systemctl, enable, --now, minecraft-admin-hook-health.timer]

  - [/usr/local/bin/update-startup-progress.py, "66", "server"]

  - [bash, -lc, "nohup /usr/local/bin/start-mc.sh > /var/log/mc-lifecycle.log 2>&1 &"]

  - [rm, -f, /tmp/ghostvoid-vm.tar.gz, /tmp/nodesource_setup.sh]
`;

  const size = new TextEncoder().encode(cloudInit).byteLength;

  if (size > MAX_CLOUD_INIT_BYTES) {
    throw new Error(
      `Cloud-init ist zu groß: ${size} Bytes. Maximum mit Sicherheitsreserve: ${MAX_CLOUD_INIT_BYTES} Bytes.`,
    );
  }

  return cloudInit;
}