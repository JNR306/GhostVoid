#!/bin/bash
set -euo pipefail
source /etc/mc-config.env

mkdir -p /mnt/minecraft
mountpoint -q /mnt/minecraft || mount -o discard,defaults "/dev/disk/by-id/scsi-0HC_Volume_${VOLUME_ID}" /mnt/minecraft

mkdir -p /mnt/minecraft/plugins/Geyser-Spigot

if [ ! -f /mnt/minecraft/plugins/Geyser-Spigot/config.yml ]; then
  cat > /mnt/minecraft/plugins/Geyser-Spigot/config.yml <<'YAML'
bedrock:
  port: 19132
  transport: nethernet

remote:
  address: auto
  port: 25565
  auth-type: floodgate
YAML
fi

chown -R 1000:1000 /mnt/minecraft
systemctl enable --now docker

python3 /usr/local/bin/update-dns.py

docker run --rm --name mc-server \
  -p 25565:25565 \
  -p 19132:19132/tcp \
  -p 19132:19132/udp \
  -v /mnt/minecraft:/data \
  -e EULA=TRUE \
  -e TYPE=PAPER \
  -e VERSION="${MC_VERSION}" \
  -e MEMORY="${MC_MEMORY}" \
  -e OPS="${MC_OPS}" \
  -e ENABLE_WHITELIST=TRUE \
  -e WHITELIST="${MC_WHITELIST}" \
  -e ENABLE_AUTOSTOP=TRUE \
  -e AUTOSTOP_TIMEOUT_INIT="${AUTOSTOP_INIT}" \
  -e AUTOSTOP_TIMEOUT_EST="${AUTOSTOP_EST}" \
  -e PLUGINS="https://download.geysermc.org/v2/projects/geyser/versions/latest/builds/latest/downloads/spigot
https://download.geysermc.org/v2/projects/floodgate/versions/latest/builds/latest/downloads/spigot" \
  itzg/minecraft-server:java25

sync
umount /mnt/minecraft
python3 /usr/local/bin/destroy-self.py
