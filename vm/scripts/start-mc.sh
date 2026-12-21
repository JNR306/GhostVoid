#!/bin/bash
set -euo pipefail

source /etc/mc-config.env

SCRIPT_START_MS=$(date +%s%3N)
MOUNT_START_MS=$(date +%s%3N)

mkdir -p /mnt/minecraft
mountpoint -q /mnt/minecraft || mount -o discard,defaults "/dev/disk/by-id/scsi-0HC_Volume_${VOLUME_ID}" /mnt/minecraft

MOUNT_END_MS=$(date +%s%3N)

TIMING_FILE="/mnt/minecraft/.ghostvoid-startup.log"
LAST_STARTUP_PROGRESS=0

log_event() {
  printf '[%s] %s\n' "$(date -Is)" "$*" | tee -a "$TIMING_FILE"
}

log_duration() {
  local label="$1"
  local start="$2"
  local end="$3"
  local duration=$((end - start))

  log_event "$label: ${duration} ms ($((duration / 1000)).$((duration % 1000 / 100)) s)"
}

update_startup_progress() {
  local progress="$1"
  local step="$2"

  if (( progress <= LAST_STARTUP_PROGRESS )); then
    return 0
  fi

  LAST_STARTUP_PROGRESS="$progress"

  if [[ -x /usr/local/bin/update-startup-progress.py ]]; then
    /usr/local/bin/update-startup-progress.py "$progress" "$step" \
      >/dev/null 2>&1 || true
  fi
}

run_timed() {
  local label="$1"
  shift

  local start
  local end
  local result=0

  start=$(date +%s%3N)
  log_event "START: $label"

  if "$@"; then
    result=0
  else
    result=$?
  fi

  end=$(date +%s%3N)

  log_duration "$label" "$start" "$end"
  log_event "EXIT CODE: $result ($label)"

  return "$result"
}

run_progress_timed() {
  local label="$1"
  local start_progress="$2"
  local end_progress="$3"
  local expected_seconds="$4"
  shift 4

  local start_ms
  local start_seconds
  local elapsed
  local current_progress
  local result_file
  local command_pid
  local command_status=1
  local end_ms

  result_file=$(mktemp /tmp/ghostvoid-startup-result.XXXXXX)

  start_ms=$(date +%s%3N)
  start_seconds=$(date +%s)

  log_event "START: $label"

  (
    set +e

    "$@" 2>&1 | while IFS= read -r line; do
      log_event "$label: $line"
    done

    command_status=${PIPESTATUS[0]}
    printf '%s\n' "$command_status" > "$result_file"
  ) &

  command_pid=$!

  while [[ ! -s "$result_file" ]]; do
    sleep 5

    elapsed=$(($(date +%s) - start_seconds))

    current_progress=$(( 
      start_progress +
      (end_progress - start_progress) * elapsed / expected_seconds
    ))

    if (( current_progress >= end_progress )); then
      current_progress=$((end_progress - 1))
    fi

    update_startup_progress "$current_progress" "server"

    if ! kill -0 "$command_pid" 2>/dev/null; then
      break
    fi
  done

  wait "$command_pid" || true

  if [[ -s "$result_file" ]]; then
    command_status=$(cat "$result_file")
  fi

  rm -f "$result_file"

  end_ms=$(date +%s%3N)

  log_duration "$label" "$start_ms" "$end_ms"
  log_event "EXIT CODE: $command_status ($label)"

  if (( command_status == 0 )); then
    update_startup_progress "$end_progress" "server"
  fi

  return "$command_status"
}

log_event "========== NEUER SERVERSTART =========="
log_event "Script gestartet: $SCRIPT_START_MS"

log_duration "VM-Scriptstart bis Volume-Mount" "$SCRIPT_START_MS" "$MOUNT_END_MS"
log_duration "Volume mounten" "$MOUNT_START_MS" "$MOUNT_END_MS"

update_startup_progress 68 "server"

log_event "========== BOOT-MESSUNGEN =========="

if command -v cloud-init >/dev/null 2>&1; then
  log_event "Cloud-Init Modulzeiten:"
  cloud-init analyze blame 2>&1 | tee -a "$TIMING_FILE" || true
fi

if command -v systemd-analyze >/dev/null 2>&1; then
  log_event "Systemstart:"
  systemd-analyze time 2>&1 | tee -a "$TIMING_FILE" || true
fi

SETUP_START_MS=$(date +%s%3N)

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

SETUP_END_MS=$(date +%s%3N)
log_duration "Geyser-Verzeichnis und Konfiguration" "$SETUP_START_MS" "$SETUP_END_MS"

update_startup_progress 70 "server"

PLUGIN_REFRESH_MARKER="/mnt/minecraft/.ghostcamp-26.4-plugin-refresh-v1"

if [[ ! -f "$PLUGIN_REFRESH_MARKER" ]]; then
  log_event "Entferne alte Plugin-JARs für das Minecraft-26.4-Update"

  find /mnt/minecraft/plugins -maxdepth 1 -type f \
    \( -iname 'Geyser-Spigot.jar' \
    -o -iname 'floodgate-spigot.jar' \
    -o -iname 'Chunky*.jar' \
    -o -iname 'ViaVersion*.jar' \
    -o -iname 'ViaBackwards*.jar' \) \
    -print -delete | tee -a "$TIMING_FILE"

  touch "$PLUGIN_REFRESH_MARKER"
fi

update_startup_progress 71 "server"

run_timed "Rekursives chown" chown -R 1000:1000 /mnt/minecraft
update_startup_progress 74 "server"

run_timed "Docker-Dienst starten" systemctl enable --now docker
update_startup_progress 76 "server"

run_timed "DNS aktualisieren" python3 /usr/local/bin/update-dns.py
update_startup_progress 79 "server"

run_progress_timed \
  "Minecraft Docker Image herunterladen" \
  79 \
  94 \
  20 \
  docker pull itzg/minecraft-server:java25

DOCKER_START_MS=$(date +%s%3N)

log_event "========== MINECRAFT START =========="
log_event "Docker-Container wird gestartet"

update_startup_progress 95 "server"

if docker run --rm --name mc-server \
  -p 25565:25565 \
  -p 19132:19132/tcp \
  -p 19132:19132/udp \
  -v /mnt/minecraft:/data \
  -e EULA=TRUE \
  -e TYPE=PAPER \
  -e VERSION="${MC_VERSION}" \
  -e PAPER_CHANNEL=experimental \
  -e PAPER_BUILD=73 \
  -e MEMORY="${MC_MEMORY}" \
  -e OPS="${MC_OPS}" \
  -e ENABLE_WHITELIST=TRUE \
  -e WHITELIST="${MC_WHITELIST}" \
  -e ENABLE_AUTOSTOP=TRUE \
  -e AUTOSTOP_TIMEOUT_INIT="${AUTOSTOP_INIT}" \
  -e AUTOSTOP_TIMEOUT_EST="${AUTOSTOP_EST}" \
  -e PLUGINS="https://download.geysermc.org/v2/projects/geyserpreview/versions/pr.7018/builds/latest/downloads/spigot,https://download.geysermc.org/v2/projects/floodgate/versions/latest/builds/latest/downloads/spigot" \
  -e HANGAR_PROJECTS="ViaVersion:5.13.2,ViaBackwards:5.13.2,Chunky:1.5.120" \
  itzg/minecraft-server:java25 2>&1 | while IFS= read -r line; do

  if [[ "$line" == *"Starting minecraft server version"* ]] ||
     [[ "$line" == *"Starting Minecraft server version"* ]] ||
     [[ "$line" == *"Loading properties"* ]]; then
    update_startup_progress 96 "server"

  elif [[ "$line" == *"Preparing level"* ]]; then
    update_startup_progress 97 "server"

  elif [[ "$line" == *"Preparing start region"* ]] ||
       [[ "$line" == *"Preparing spawn area"* ]]; then
    update_startup_progress 98 "server"

  elif [[ "$line" == *"Done ("* ]]; then
    log_event "========== PAPER BEREIT =========="
    update_startup_progress 99 "server"
  fi

  printf '[%s] MINECRAFT: %s\n' "$(date -Is)" "$line" | tee -a "$TIMING_FILE"
done; then
  DOCKER_STATUS=0
else
  DOCKER_STATUS=$?
fi

DOCKER_END_MS=$(date +%s%3N)

log_duration "Minecraft-Container bis zum Beenden" "$DOCKER_START_MS" "$DOCKER_END_MS"

if [ "$DOCKER_STATUS" -ne 0 ]; then
  log_event "Minecraft-Container mit Fehler beendet: $DOCKER_STATUS"
  exit "$DOCKER_STATUS"
fi

run_timed "Dateisystem synchronisieren" sync

log_event "========== SERVER WIRD BEENDET =========="

umount /mnt/minecraft

python3 /usr/local/bin/destroy-self.py