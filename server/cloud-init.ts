import { MC_CONFIG } from "./config";
import updateDnsPy from "./scripts/update-dns.py?raw";
import destroySelfPy from "./scripts/destroy-self.py?raw";
import startMcSh from "./scripts/start-mc.sh?raw";

export interface McEnv {
  APP_PIN: string;
  ADMIN_PIN: string;
  HCLOUD_TOKEN: string;
  CF_API_TOKEN: string;
  CF_ZONE_ID: string;
  CF_RECORD_NAME: string;
  VOLUME_ID: string;
}

const indent = (text: string) =>
  text.trim().split("\n").map((line) => `      ${line}`).join("\n");

export function buildCloudInit(env: McEnv): string {
  const envFile = [
    `HCLOUD_TOKEN="${env.HCLOUD_TOKEN}"`,
    `CF_API_TOKEN="${env.CF_API_TOKEN}"`,
    `CF_ZONE_ID="${env.CF_ZONE_ID}"`,
    `CF_RECORD_NAME="${env.CF_RECORD_NAME}"`,
    `VOLUME_ID="${env.VOLUME_ID}"`,
    `MC_VERSION="${MC_CONFIG.MC_VERSION}"`,
    `MC_MEMORY="${MC_CONFIG.MC_MEMORY}"`,
    `MC_OPS="${MC_CONFIG.MC_OPS}"`,
    `MC_WHITELIST="${MC_CONFIG.MC_WHITELIST}"`,
    `AUTOSTOP_INIT="${MC_CONFIG.AUTOSTOP_INIT}"`,
    `AUTOSTOP_EST="${MC_CONFIG.AUTOSTOP_EST}"`,
  ].join("\n");

  return `#cloud-config
package_update: true
packages:
  - docker.io

write_files:
  - path: /etc/mc-config.env
    permissions: '0600'
    content: |
${indent(envFile)}

  - path: /usr/local/bin/update-dns.py
    permissions: '0755'
    content: |
${indent(updateDnsPy)}

  - path: /usr/local/bin/destroy-self.py
    permissions: '0755'
    content: |
${indent(destroySelfPy)}

  - path: /usr/local/bin/start-mc.sh
    permissions: '0755'
    content: |
${indent(startMcSh)}

runcmd:
  - nohup /usr/local/bin/start-mc.sh > /var/log/mc-lifecycle.log 2>&1 &
`;
}
