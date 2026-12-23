#!/usr/bin/env bash

set -Eeuo pipefail

RELEASE_URL="${1:-}"

INSTALL_DIR="/opt/ghostvoid-vm"
SYSTEMD_DIR="/etc/systemd/system"
SERVICE="minecraft-admin-hook.service"

WORK_DIR="$(mktemp -d /tmp/ghostvoid-vm-update.XXXXXX)"
EXTRACT_DIR="$WORK_DIR/extracted"
BACKUP_DIR="$WORK_DIR/backup"
ARCHIVE="$WORK_DIR/ghostvoid-vm.tar.gz"

INSTALL_APPLIED=0
UPDATE_SUCCESS=0

cleanup() {
  local status=$?

  trap - EXIT

  if [[ "$status" -ne 0 && "$INSTALL_APPLIED" -eq 1 ]]; then
    echo "Update failed. Restoring previous release..."

    for directory in api scripts; do
      rm -rf "$INSTALL_DIR/$directory"

      if [[ -d "$BACKUP_DIR/$directory" ]]; then
        cp -a "$BACKUP_DIR/$directory" "$INSTALL_DIR/$directory"
      fi
    done

    for unit in "$EXTRACT_DIR"/systemd/*; do
      [[ -f "$unit" ]] || continue

      local name
      name="$(basename "$unit")"

      if [[ -f "$BACKUP_DIR/systemd/$name" ]]; then
        cp -a "$BACKUP_DIR/systemd/$name" "$SYSTEMD_DIR/$name"
      else
        rm -f "$SYSTEMD_DIR/$name"
      fi
    done

    systemctl daemon-reload || true
    systemctl restart "$SERVICE" || true
  fi

  rm -rf "$WORK_DIR"
  rm -f "$0"

  exit "$status"
}

trap cleanup EXIT

if [[ -z "$RELEASE_URL" || "$RELEASE_URL" != https://* ]]; then
  echo "Error: A valid HTTPS release URL is required." >&2
  exit 1
fi

exec 9>/run/ghostvoid-vm-update.lock

if ! flock -n 9; then
  echo "An update is already running." >&2
  exit 1
fi

# Give the API enough time to return the HTTP response.
sleep 2

echo "Downloading VM release..."

curl \
  --fail \
  --location \
  --silent \
  --show-error \
  --retry 2 \
  --output "$ARCHIVE" \
  "$RELEASE_URL"

if [[ ! -s "$ARCHIVE" ]]; then
  echo "Error: Release archive is empty." >&2
  exit 1
fi

echo "Validating archive..."

if ! tar -tzf "$ARCHIVE" > "$WORK_DIR/archive-list.txt"; then
  echo "Error: Invalid release archive." >&2
  exit 1
fi

while IFS= read -r entry; do
  case "$entry" in
    ""|/*|..|../*|*/../*|*/..)
      echo "Error: Unsafe archive path: $entry" >&2
      exit 1
      ;;
  esac

  case "$entry" in
    api|api/*|scripts|scripts/*|systemd|systemd/*)
      ;;
    *)
      echo "Error: Unexpected archive entry: $entry" >&2
      exit 1
      ;;
  esac
done < "$WORK_DIR/archive-list.txt"

mkdir -p "$EXTRACT_DIR" "$BACKUP_DIR" "$INSTALL_DIR"

tar \
  --no-same-owner \
  --no-same-permissions \
  -xzf "$ARCHIVE" \
  -C "$EXTRACT_DIR"

if [[ ! -s "$EXTRACT_DIR/api/index.mjs" ]]; then
  echo "Error: API bundle missing from release." >&2
  exit 1
fi

if [[ ! -f "$EXTRACT_DIR/scripts/update-vm.sh" ]]; then
  echo "Error: Update script missing from release." >&2
  exit 1
fi

if [[ ! -f "$EXTRACT_DIR/systemd/minecraft-admin-hook.service" ]]; then
  echo "Error: Admin hook systemd service missing from release." >&2
  exit 1
fi

shopt -s nullglob
UNIT_FILES=("$EXTRACT_DIR"/systemd/*)

if [[ "${#UNIT_FILES[@]}" -eq 0 ]]; then
  echo "Error: No systemd files found in release." >&2
  exit 1
fi

echo "Creating backup..."

mkdir -p "$BACKUP_DIR/systemd"

for directory in api scripts; do
  if [[ -d "$INSTALL_DIR/$directory" ]]; then
    cp -a "$INSTALL_DIR/$directory" "$BACKUP_DIR/$directory"
  fi
done

for unit in "${UNIT_FILES[@]}"; do
  [[ -f "$unit" ]] || continue

  name="$(basename "$unit")"
  target="$SYSTEMD_DIR/$name"

  if [[ -f "$target" ]]; then
    cp -a "$target" "$BACKUP_DIR/systemd/$name"
  fi
done

echo "Installing VM release..."

INSTALL_APPLIED=1

mkdir -p "$INSTALL_DIR/api" "$INSTALL_DIR/scripts" "$SYSTEMD_DIR"

cp -a "$EXTRACT_DIR/api/." "$INSTALL_DIR/api/"
cp -a "$EXTRACT_DIR/scripts/." "$INSTALL_DIR/scripts/"

for unit in "${UNIT_FILES[@]}"; do
  [[ -f "$unit" ]] || continue

  install -m 0644 "$unit" "$SYSTEMD_DIR/$(basename "$unit")"
done

echo "Reloading systemd..."

systemctl daemon-reload

echo "Restarting Admin Hook..."

systemctl restart "$SERVICE"

UPDATE_SUCCESS=1
INSTALL_APPLIED=0

echo "VM release updated successfully."