#!/bin/bash
set -euo pipefail

umask 077

SCRIPT_START_MS=$(date +%s%3N)
MOUNT_START_MS=$(date +%s%3N)

RUN_DIR=""
LIFECYCLE_LOG=""
STARTUP_TIMINGS_LOG=""
CONTAINER_LOG=""
DOCKER_LOG=""
SYSTEM_LOG=""
METADATA_FILE=""
SCRIPT_OUTPUT_LOG=""
CONTAINER_ID_FILE=""
LEGACY_STARTUP_LOG="/mnt/minecraft/.ghostvoid-startup.log"

LAST_STARTUP_PROGRESS=0
RUN_STARTED_AT=$(date -Is)

DOCKER_EVENTS_PID=""
DOCKER_JOURNAL_PID=""
KERNEL_JOURNAL_PID=""
SCRIPT_OUTPUT_TEE_PID=""
SCRIPT_OUTPUT_ACTIVE=0
CLEANUP_STARTED=0

log_event() {
  local message="$*"
  local line="[$(date -Is)] $message"

  if [[ -n "$LIFECYCLE_LOG" ]]; then
    printf '%s\n' "$line" | tee -a "$LIFECYCLE_LOG" "$LEGACY_STARTUP_LOG"
  elif mountpoint -q /mnt/minecraft 2>/dev/null; then
    printf '%s\n' "$line" | tee -a "$LEGACY_STARTUP_LOG"
  else
    printf '%s\n' "$line" >&2
    logger -t ghostvoid-start-mc -- "$message" 2>/dev/null || true
  fi
}

log_duration() {
  local label="$1"
  local start="$2"
  local end="$3"
  local duration=$((end - start))
  local message="$label: ${duration} ms ($((duration / 1000)).$((duration % 1000 / 100)) s)"

  if [[ -n "$STARTUP_TIMINGS_LOG" ]]; then
    printf '[%s] %s\n' "$(date -Is)" "$message" >> "$STARTUP_TIMINGS_LOG"
  fi

  log_event "$message"
}

log_container_line() {
  local line="$1"

  if [[ -n "$CONTAINER_LOG" ]]; then
    printf '[%s] %s\n' "$(date -Is)" "$line" \
      | tee -a "$CONTAINER_LOG" "$LEGACY_STARTUP_LOG" >/dev/null
  else
    log_event "MINECRAFT: $line"
  fi
}

log_system_line() {
  local source="$1"
  local line="$2"

  if [[ -n "$SYSTEM_LOG" ]]; then
    printf '[%s] %s: %s\n' "$(date -Is)" "$source" "$line" >> "$SYSTEM_LOG"
  fi

  log_event "$source: $line"
}

stop_background_process() {
  local pid="${1:-}"

  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
}

stop_log_watchers() {
  stop_background_process "$DOCKER_EVENTS_PID"
  stop_background_process "$DOCKER_JOURNAL_PID"
  stop_background_process "$KERNEL_JOURNAL_PID"

  DOCKER_EVENTS_PID=""
  DOCKER_JOURNAL_PID=""
  KERNEL_JOURNAL_PID=""
}

restore_script_output() {
  if [[ "$SCRIPT_OUTPUT_ACTIVE" -eq 1 ]]; then
    exec 1>&3 2>&4
    exec 3>&- 4>&-

    wait "$SCRIPT_OUTPUT_TEE_PID" 2>/dev/null || true

    SCRIPT_OUTPUT_ACTIVE=0
    SCRIPT_OUTPUT_TEE_PID=""
  fi
}

stop_minecraft_container() {
  local container_ref="mc-server"
  local container_id=""
  local running=""

  if [[ -n "$CONTAINER_ID_FILE" && -s "$CONTAINER_ID_FILE" ]]; then
    container_id=$(cat "$CONTAINER_ID_FILE" 2>/dev/null || true)

    if [[ -n "$container_id" ]]; then
      container_ref="$container_id"
    fi
  fi

  if ! command -v docker >/dev/null 2>&1; then
    log_event "Docker-CLI nicht verfügbar; Container-Stop kann nicht ausgeführt werden."
    return 0
  fi

  if ! timeout 10 docker info >/dev/null 2>&1; then
    log_event "Docker-Daemon nicht erreichbar; Containerstatus kann nicht geprüft werden."
    return 0
  fi

  if ! timeout 10 docker inspect "$container_ref" >/dev/null 2>&1; then
    log_event "Minecraft-Container ist bereits beendet oder entfernt."
    return 0
  fi

  running=$(timeout 10 docker inspect --format '{{.State.Running}}' "$container_ref" 2>/dev/null || true)

  if [[ "$running" == "true" ]]; then
    log_event "Minecraft-Container läuft noch; kontrollierter Stop wird ausgeführt."

    if [[ -n "$DOCKER_LOG" ]]; then
      timeout 40 docker stop --time 30 "$container_ref" >> "$DOCKER_LOG" 2>&1 || true
    else
      timeout 40 docker stop --time 30 "$container_ref" >/dev/null 2>&1 || true
    fi
  fi

  if timeout 10 docker inspect "$container_ref" >/dev/null 2>&1; then
    log_event "Entferne verbliebenen Minecraft-Container."

    if [[ -n "$DOCKER_LOG" ]]; then
      timeout 20 docker rm --force "$container_ref" >> "$DOCKER_LOG" 2>&1 || true
    else
      timeout 20 docker rm --force "$container_ref" >/dev/null 2>&1 || true
    fi
  fi
}

on_exit() {
  local exit_status=$?
  local cleanup_status=0
  local volume_unmounted=1
  local attempt=1

  if (( CLEANUP_STARTED )); then
    return
  fi

  CLEANUP_STARTED=1
  trap - EXIT INT TERM HUP
  set +e

  log_event "========== EXIT-CLEANUP =========="
  log_event "Start-Script beendet; ursprünglicher Exit-Code: $exit_status"

  stop_minecraft_container
  stop_log_watchers

  if [[ -n "$DOCKER_LOG" ]]; then
    printf '\n[%s] Docker-Status beim Script-Ende\n' "$(date -Is)" >> "$DOCKER_LOG"
    timeout 15 docker ps -a --no-trunc >> "$DOCKER_LOG" 2>&1 || true
  fi

  if [[ -n "$METADATA_FILE" ]]; then
    {
      printf 'finished_at=%s\n' "$(date -Is)"
      printf 'exit_code=%s\n' "$exit_status"
      printf 'cleanup=started\n'
    } >> "$METADATA_FILE"
  fi

  log_event "Logdateien werden synchronisiert."
  sync

  restore_script_output

  if mountpoint -q /mnt/minecraft 2>/dev/null; then
    volume_unmounted=0

    while (( attempt <= 3 )); do
      if sync && umount /mnt/minecraft; then
        volume_unmounted=1
        break
      fi

      logger -t ghostvoid-start-mc -- \
        "Volume /mnt/minecraft konnte beim Versuch $attempt nicht ausgehängt werden." \
        2>/dev/null || true

      sleep 2
      attempt=$((attempt + 1))
    done

    if (( volume_unmounted == 0 )); then
      logger -t ghostvoid-start-mc -- \
        "Minecraft-Cleanup abgebrochen: /mnt/minecraft ist weiterhin gemountet; VM wurde nicht gelöscht." \
        2>/dev/null || true

      if (( exit_status == 0 )); then
        exit_status=1
      fi

      exit "$exit_status"
    fi
  fi

  logger -t ghostvoid-start-mc -- \
    "Minecraft-Volume ist ausgehängt; VM-Cleanup wird gestartet." \
    2>/dev/null || true

  if [[ -x /usr/local/bin/destroy-self.py ]]; then
    python3 /usr/local/bin/destroy-self.py
    cleanup_status=$?

    if (( cleanup_status != 0 )); then
      logger -t ghostvoid-start-mc -- \
        "destroy-self.py ist mit Exit-Code $cleanup_status fehlgeschlagen." \
        2>/dev/null || true

      if (( exit_status == 0 )); then
        exit_status="$cleanup_status"
      fi
    fi
  else
    logger -t ghostvoid-start-mc -- \
      "FEHLER: /usr/local/bin/destroy-self.py fehlt; VM konnte nicht automatisch gelöscht werden." \
      2>/dev/null || true

    if (( exit_status == 0 )); then
      exit_status=1
    fi
  fi

  exit "$exit_status"
}

trap on_exit EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 129' HUP

source /etc/mc-config.env

mkdir -p /mnt/minecraft
mountpoint -q /mnt/minecraft || mount -o discard,defaults "/dev/disk/by-id/scsi-0HC_Volume_${VOLUME_ID}" /mnt/minecraft

MOUNT_END_MS=$(date +%s%3N)

RUNS_DIR="/mnt/minecraft/logs/runs"
mkdir -p "$RUNS_DIR"

RUN_TIMESTAMP=$(date -u +%Y-%m-%d_%H-%M-%S)
RUN_DIR=$(mktemp -d "${RUNS_DIR}/${RUN_TIMESTAMP}_XXXXXX")

LIFECYCLE_LOG="${RUN_DIR}/lifecycle.log"
STARTUP_TIMINGS_LOG="${RUN_DIR}/startup-timings.log"
CONTAINER_LOG="${RUN_DIR}/container.log"
DOCKER_LOG="${RUN_DIR}/docker.log"
SYSTEM_LOG="${RUN_DIR}/system.log"
METADATA_FILE="${RUN_DIR}/metadata.txt"
SCRIPT_OUTPUT_LOG="${RUN_DIR}/script-output.log"
CONTAINER_ID_FILE="${RUN_DIR}/container.id"

# Docker memory limit covers the full container, not only the Java heap.
# Give the container 25% headroom over the configured Java heap and 512 MiB swap.
case "$MC_MEMORY" in
  2000M)
    DOCKER_MEMORY_LIMIT="2560m"
    DOCKER_MEMORY_SWAP_LIMIT_WITH_RESERVE="3072m"
    ;;
  5G)
    DOCKER_MEMORY_LIMIT="6400m"
    DOCKER_MEMORY_SWAP_LIMIT_WITH_RESERVE="6912m"
    ;;
  11G)
    DOCKER_MEMORY_LIMIT="14080m"
    DOCKER_MEMORY_SWAP_LIMIT_WITH_RESERVE="14592m"
    ;;
  *)
    log_event "FEHLER: Unbekanntes MC_MEMORY-Profil '$MC_MEMORY'. Docker-Start wird verweigert."
    exit 1
    ;;
esac

DOCKER_MEMORY_SWAP_LIMIT="$DOCKER_MEMORY_LIMIT"
HOST_SWAP_ACTIVE=0
SWAP_SETUP_RESULT="not-run"

{
  printf 'run_id=%s\n' "$(basename "$RUN_DIR")"
  printf 'started_at=%s\n' "$RUN_STARTED_AT"
  printf 'hostname=%s\n' "$(hostname)"
  printf 'kernel=%s\n' "$(uname -r)"
  printf 'minecraft_version=%s\n' "$MC_VERSION"
  printf 'memory=%s\n' "$MC_MEMORY"
  printf 'docker_memory_limit=%s\n' "$DOCKER_MEMORY_LIMIT"
  printf 'docker_image=%s\n' 'itzg/minecraft-server:java25'
  printf 'paper_channel=%s\n' 'experimental'
  printf 'paper_build=%s\n' '73'
  printf 'volume_mount=%s\n' '/mnt/minecraft'
  printf 'paper_log_directory=%s\n' '/mnt/minecraft/logs'
  printf 'paper_log_format=%s\n' 'json'
  printf 'paper_log_max_archives=%s\n' '2147483647'
} > "$METADATA_FILE"

exec 3>&1 4>&2
exec > >(tee -a "$SCRIPT_OUTPUT_LOG") 2>&1
SCRIPT_OUTPUT_TEE_PID=$!
SCRIPT_OUTPUT_ACTIVE=1

log_event "========== NEUER SERVERSTART =========="
log_event "Run-ID: $(basename "$RUN_DIR")"
log_event "Run-Logs: $RUN_DIR"
log_event "Script gestartet: $SCRIPT_START_MS"
log_event "Minecraft-Version: $MC_VERSION"
log_event "Java-Heap: $MC_MEMORY"
log_event "Docker-Speicherlimit: $DOCKER_MEMORY_LIMIT"
log_event "Docker-Swap-Fallback-Limit (ohne Host-Swap): $DOCKER_MEMORY_SWAP_LIMIT"

log_duration "VM-Scriptstart bis Volume-Mount" "$SCRIPT_START_MS" "$MOUNT_END_MS"
log_duration "Volume mounten" "$MOUNT_START_MS" "$MOUNT_END_MS"

log_event "========== HOST-SWAP SETUP =========="
SWAP_SETUP_SCRIPT="/opt/ghostvoid-vm/scripts/setup-swap.sh"

if [[ -f "$SWAP_SETUP_SCRIPT" ]]; then
  # Run through bash so an archive that lost the executable bit still works.
  if bash "$SWAP_SETUP_SCRIPT"; then
    SWAP_SETUP_RESULT="success"
    log_event "Swap-Setup-Skript erfolgreich abgeschlossen."
  else
    SWAP_SETUP_STATUS=$?
    SWAP_SETUP_RESULT="failed:${SWAP_SETUP_STATUS}"
    log_event "WARNUNG: Swap-Setup fehlgeschlagen (Exit-Code ${SWAP_SETUP_STATUS}); Minecraft startet ohne zusätzliche Swap-Reserve weiter."
  fi
else
  SWAP_SETUP_RESULT="missing"
  log_event "WARNUNG: Swap-Setup-Skript fehlt: $SWAP_SETUP_SCRIPT. Minecraft startet ohne zusätzliche Swap-Reserve weiter."
fi

SYSCTL_SWAPPINESS=$(sysctl -n vm.swappiness 2>/dev/null || printf 'unknown')
ACTIVE_SWAP_NAMES=$(swapon --noheadings --show=NAME 2>/dev/null || true)

if [[ "$SWAP_SETUP_RESULT" == "success" ]] &&
   [[ -n "$ACTIVE_SWAP_NAMES" ]] &&
   [[ "$SYSCTL_SWAPPINESS" == "1" ]]; then
  HOST_SWAP_ACTIVE=1
  DOCKER_MEMORY_SWAP_LIMIT="$DOCKER_MEMORY_SWAP_LIMIT_WITH_RESERVE"
  log_event "Host-Swap aktiv und swappiness=1 bestätigt; Minecraft erhält maximal 512 MiB zusätzlichen Swap."
else
  HOST_SWAP_ACTIVE=0
  DOCKER_MEMORY_SWAP_LIMIT="$DOCKER_MEMORY_LIMIT"
  log_event "Host-Swap-Setup nicht vollständig bestätigt; Container-Swap bleibt deaktiviert. RAM-Limit bleibt aktiv."
fi

{
  printf 'host_swap_active=%s\n' "$HOST_SWAP_ACTIVE"
  printf 'swap_setup_result=%s\n' "$SWAP_SETUP_RESULT"
  printf 'docker_memory_swap_limit=%s\n' "$DOCKER_MEMORY_SWAP_LIMIT"
} >> "$METADATA_FILE"

log_event "Finales Docker-RAM-Limit: $DOCKER_MEMORY_LIMIT"
log_event "Finales Docker-RAM-plus-Swap-Limit: $DOCKER_MEMORY_SWAP_LIMIT"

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

  if "$@" 2>&1 | while IFS= read -r line; do
    log_event "$label: $line"
  done; then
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

    current_progress=$((start_progress + (end_progress - start_progress) * elapsed / expected_seconds))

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

update_startup_progress 68 "server"

log_event "========== BOOT-MESSUNGEN =========="

if command -v cloud-init >/dev/null 2>&1; then
  log_event "Cloud-Init Modulzeiten:"

  cloud-init analyze blame 2>&1 | while IFS= read -r line; do
    log_system_line "cloud-init" "$line"
  done || true
fi

if command -v systemd-analyze >/dev/null 2>&1; then
  log_event "Systemstart:"

  systemd-analyze time 2>&1 | while IFS= read -r line; do
    log_system_line "systemd-analyze" "$line"
  done || true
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
    -print -delete | while IFS= read -r file; do
      log_event "Alte Plugin-JAR entfernt: $file"
    done

  touch "$PLUGIN_REFRESH_MARKER"
fi

update_startup_progress 71 "server"

run_timed "Rekursives chown" chown -R 1000:1000 /mnt/minecraft
update_startup_progress 74 "server"

run_timed "Docker-Dienst starten" systemctl enable --now docker
update_startup_progress 76 "server"

if command -v journalctl >/dev/null 2>&1; then
  journalctl -f -n 0 -u docker.service -u containerd.service -o short-iso \
    >> "$SYSTEM_LOG" 2>&1 &
  DOCKER_JOURNAL_PID=$!

  journalctl -k -f -n 0 -o short-iso \
    >> "$SYSTEM_LOG" 2>&1 &
  KERNEL_JOURNAL_PID=$!
fi

run_timed "DNS aktualisieren" python3 /usr/local/bin/update-dns.py
update_startup_progress 79 "server"

run_progress_timed \
  "Minecraft Docker Image herunterladen" \
  79 \
  94 \
  20 \
  docker pull itzg/minecraft-server:java25

{
  printf '\n[%s] Docker-Version und Image-Informationen\n' "$(date -Is)"
  docker version
  docker info --format 'ServerVersion={{.ServerVersion}} StorageDriver={{.Driver}} DockerRootDir={{.DockerRootDir}}'
  docker image inspect itzg/minecraft-server:java25 \
    --format 'ImageID={{.Id}} Created={{.Created}}'
} >> "$DOCKER_LOG" 2>&1 || true

docker events --filter "container=mc-server" --format '{{json .}}' \
  >> "$DOCKER_LOG" 2>&1 &

DOCKER_EVENTS_PID=$!

DOCKER_START_MS=$(date +%s%3N)

log_event "========== MINECRAFT START =========="
log_event "Docker-Container wird gestartet"

update_startup_progress 95 "server"

if docker run --rm --name mc-server --cidfile "$CONTAINER_ID_FILE" \
  --memory="$DOCKER_MEMORY_LIMIT" \
  --memory-swap="$DOCKER_MEMORY_SWAP_LIMIT" \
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
  -e PLUGINS="https://download.geysermc.org/v2/projects/geyserpreview/versions/pr.7018/builds/453/downloads/spigot,https://download.geysermc.org/v2/projects/floodgate/versions/latest/builds/latest/downloads/spigot" \
  -e HANGAR_PROJECTS="ViaVersion:5.13.2,ViaBackwards:5.13.2,Chunky:1.5.120" \
  -e GENERATE_LOG4J2_CONFIG=true \
  -e LOG_LEVEL=info \
  -e ROLLING_LOG_MAX_FILES=2147483647 \
  -e LOG_FILE_FORMAT=json \
  itzg/minecraft-server:java25 2>&1 | while IFS= read -r line; do

    log_container_line "$line"

    if [[ "$line" == *"Starting minecraft server version"* ]] ||
       [[ "$line" == *"Starting Minecraft server version"* ]] ||
       [[ "$line" == *"Loading properties"* ]]; then
      update_startup_progress 96 "server"

    elif [[ "$line" == *"Preparing level"* ]]; then
      update_startup_progress 97 "server"

    elif [[ "$line" == *"Preparing start region"* ]] ||
         [[ "$line" == *"Preparing spawn area"* ]]; then
      update_startup_progress 98 "server"

    elif [[ "$line" == *'Done ('*'For help, type "help"'* ]]; then
      log_event "========== PAPER BEREIT =========="
      update_startup_progress 99 "server"
    fi
  done; then
  DOCKER_STATUS=0
else
  DOCKER_STATUS=$?
fi

DOCKER_END_MS=$(date +%s%3N)

log_duration "Minecraft-Container bis zum Beenden" "$DOCKER_START_MS" "$DOCKER_END_MS"

if [[ -s "$CONTAINER_ID_FILE" ]]; then
  log_event "Docker-Container-ID: $(cat "$CONTAINER_ID_FILE")"
fi

if [[ "$DOCKER_STATUS" -ne 0 ]]; then
  log_event "Minecraft-Container mit Fehler beendet: $DOCKER_STATUS"
  exit "$DOCKER_STATUS"
fi

log_event "========== SERVER WIRD BEENDET =========="
log_event "Paper-Logs: /mnt/minecraft/logs/"
log_event "Run-Logs werden im EXIT-Cleanup gesichert: $RUN_DIR"

exit 0