#!/usr/bin/env bash
set -euo pipefail

if command -v pm2 >/dev/null 2>&1; then
  pm2 start backend/server.js --name voting-backend --env production || pm2 restart voting-backend --env production
else
  echo "PM2 not installed; backend must be started manually"
fi
