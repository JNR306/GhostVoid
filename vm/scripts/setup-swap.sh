#!/usr/bin/env bash
set -Eeuo pipefail

SWAPFILE="/swapfile"
SWAP_SIZE_BYTES=$((1024 * 1024 * 1024))
SWAP_SIZE_MIB=1024
SWAPPINESS=1
SYSCTL_FILE="/etc/sysctl.d/99-ghostcamp-memory.conf"
FSTAB_FILE="/etc/fstab"

log() {
  printf '[%s] %s\n' "$(date -Is)" "$*"
}

fail() {
  log "FEHLER: $*" >&2
  exit 1
}

if [[ "${EUID}" -ne 0 ]]; then
  fail "Dieses Skript muss als root ausgeführt werden."
fi

for command_name in swapon mkswap findmnt sysctl; do
  command -v "$command_name" >/dev/null 2>&1 || fail "Benötigter Befehl fehlt: $command_name"
done

ROOT_FS=$(findmnt -n -o FSTYPE /)
log "Root-Dateisystem: $ROOT_FS"

# Bestehende Swap-Geräte oder -Dateien werden nicht verändert.
ACTIVE_SWAP=$(swapon --noheadings --show=NAME 2>/dev/null | sed '/^[[:space:]]*$/d' || true)
SWAPFILE_ACTIVE=0

if printf '%s\n' "$ACTIVE_SWAP" | grep -Fxq "$SWAPFILE"; then
  SWAPFILE_ACTIVE=1
  log "$SWAPFILE ist bereits aktiv."
elif [[ -n "$ACTIVE_SWAP" ]]; then
  log "Ein anderer Swap-Bereich ist bereits aktiv; er wird nicht verändert und es wird kein weiterer angelegt."
else
  if [[ ! -e "$SWAPFILE" ]]; then
    case "$ROOT_FS" in
      ext4|xfs)
        log "Erzeuge ${SWAP_SIZE_MIB} MiB Swap-Datei unter $SWAPFILE."
        if command -v fallocate >/dev/null 2>&1; then
          if ! fallocate -l "$SWAP_SIZE_BYTES" "$SWAPFILE"; then
            rm -f "$SWAPFILE"
            log "fallocate fehlgeschlagen; verwende dd als Fallback."
            dd if=/dev/zero of="$SWAPFILE" bs=1M count="$SWAP_SIZE_MIB" status=progress
          fi
        else
          dd if=/dev/zero of="$SWAPFILE" bs=1M count="$SWAP_SIZE_MIB" status=progress
        fi
        ;;
      btrfs)
        command -v btrfs >/dev/null 2>&1 || fail "Btrfs erkannt, aber das btrfs-Werkzeug fehlt."
        log "Erzeuge Btrfs-kompatible Swap-Datei."
        btrfs filesystem mkswapfile --size 1G "$SWAPFILE"
        ;;
      *)
        fail "Nicht unterstütztes Root-Dateisystem '$ROOT_FS'. Swap-Datei wird aus Sicherheitsgründen nicht erstellt."
        ;;
    esac
  else
    ACTUAL_SIZE=$(stat -c '%s' "$SWAPFILE")
    [[ "$ACTUAL_SIZE" -eq "$SWAP_SIZE_BYTES" ]] || fail "$SWAPFILE existiert bereits mit unerwarteter Größe (${ACTUAL_SIZE} Bytes); Datei wird nicht überschrieben."
    log "$SWAPFILE existiert bereits in passender Größe und wird aktiviert."
  fi

  chmod 600 "$SWAPFILE"
  mkswap "$SWAPFILE"
  swapon "$SWAPFILE"
  SWAPFILE_ACTIVE=1
  log "Swap-Datei wurde aktiviert."
fi

# Persistente Aktivierung beim Booten sicherstellen, ohne Duplikate anzulegen.
if (( SWAPFILE_ACTIVE )); then
  if ! grep -Eq '^[[:space:]]*/swapfile[[:space:]]' "$FSTAB_FILE"; then
    {
      printf '\n# GhostCamp emergency swap\n'
      printf '%s none swap sw 0 0\n' "$SWAPFILE"
    } >> "$FSTAB_FILE"
    log "Swap-Eintrag wurde zu $FSTAB_FILE hinzugefügt."
  else
    log "Swap-Eintrag ist bereits in $FSTAB_FILE vorhanden."
  fi
fi

# Sehr niedrige Swappiness: Swap bleibt eine Reserve und wird nicht aktiv bevorzugt.
cat > "$SYSCTL_FILE" <<EOF_SYSCTL
# Keep disk swap as an emergency reserve for GhostCamp.
vm.swappiness=$SWAPPINESS
EOF_SYSCTL
sysctl --load "$SYSCTL_FILE" >/dev/null
log "vm.swappiness=$SWAPPINESS wurde gesetzt und dauerhaft konfiguriert."

log "Aktueller Swap-Status:"
swapon --show
free -h