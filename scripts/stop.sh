#!/usr/bin/env bash
set -euo pipefail

if command -v pm2 >/dev/null 2>&1; then
  pm2 stop voting-backend || true
  pm2 delete voting-backend || true
fi
