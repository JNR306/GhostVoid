#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

OUTPUT_DIR="$ROOT_DIR/frontend/public/_vm"
OUTPUT_FILE="$OUTPUT_DIR/ghostvoid-vm.tar.gz"

STAGING_DIR="$(mktemp -d)"
RELEASE_DIR="$STAGING_DIR/release"

cleanup() {
  rm -rf "$STAGING_DIR"
}

trap cleanup EXIT

echo "Building VM API..."

cd "$ROOT_DIR"
pnpm run build:vm-api

API_BUNDLE="$ROOT_DIR/dist/vm-api/index.mjs"

if [[ ! -s "$API_BUNDLE" ]]; then
  echo "Error: VM API bundle not found: $API_BUNDLE" >&2
  exit 1
fi

mkdir -p \
  "$RELEASE_DIR/api" \
  "$RELEASE_DIR/scripts" \
  "$RELEASE_DIR/systemd" \
  "$OUTPUT_DIR"

echo "Copying API bundle..."

cp "$API_BUNDLE" "$RELEASE_DIR/api/index.mjs"

VM_SCRIPTS=(
  "start-mc.sh"
  "setup-swap.sh"
  "update-dns.py"
  "destroy-self.py"
  "update-startup-progress.py"
  "update-vm.sh"
)

for file in "${VM_SCRIPTS[@]}"; do
  SOURCE="$ROOT_DIR/vm/scripts/$file"

  if [[ ! -f "$SOURCE" ]]; then
    echo "Error: Missing VM script: $SOURCE" >&2
    exit 1
  fi

  cp "$SOURCE" "$RELEASE_DIR/scripts/$file"
done

chmod 0755 "$RELEASE_DIR/scripts/start-mc.sh"
chmod 0755 "$RELEASE_DIR/scripts/update-dns.py"
chmod 0755 "$RELEASE_DIR/scripts/destroy-self.py"
chmod 0755 "$RELEASE_DIR/scripts/update-startup-progress.py"
chmod 0755 "$RELEASE_DIR/scripts/update-vm.sh"

echo "Copying systemd services..."

SYSTEMD_FILES=(
  "minecraft-admin-hook.service"
  "minecraft-admin-hook-health.service"
  "minecraft-admin-hook-health.timer"
  "minecraft-admin-hook-restart.service"
)

for file in "${SYSTEMD_FILES[@]}"; do
  SOURCE="$ROOT_DIR/vm/systemd/$file"

  if [[ ! -f "$SOURCE" ]]; then
    echo "Error: Missing systemd file: $SOURCE" >&2
    exit 1
  fi

  cp "$SOURCE" "$RELEASE_DIR/systemd/$file"
done

chmod 0644 "$RELEASE_DIR/systemd/"*

echo "Creating release archive..."

rm -f "$OUTPUT_FILE"

tar -czf "$OUTPUT_FILE" \
  -C "$RELEASE_DIR" \
  api scripts systemd

if [[ ! -s "$OUTPUT_FILE" ]]; then
  echo "Error: Release archive was not created." >&2
  exit 1
fi

echo ""
echo "VM release created successfully:"
echo "$OUTPUT_FILE"

echo ""
echo "Archive contents:"
tar -tzf "$OUTPUT_FILE"

echo ""
echo "Archive size:"
du -h "$OUTPUT_FILE"