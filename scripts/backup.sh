#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$ROOT_DIR/backups"
mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR/$TIMESTAMP"
cp -R "$ROOT_DIR/backend" "$BACKUP_DIR/$TIMESTAMP/"
cp -R "$ROOT_DIR/frontend" "$BACKUP_DIR/$TIMESTAMP/"
cp -R "$ROOT_DIR/ml-service" "$BACKUP_DIR/$TIMESTAMP/"
cp -R "$ROOT_DIR/nginx" "$BACKUP_DIR/$TIMESTAMP/"
cp -R "$ROOT_DIR/deployment" "$BACKUP_DIR/$TIMESTAMP/"

echo "Backup created at $BACKUP_DIR/$TIMESTAMP"
