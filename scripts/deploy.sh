#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "[deploy] Building frontend"
cd frontend && npm install && npm run build && cd "$ROOT_DIR"

echo "[deploy] Starting backend via PM2"
cd backend && npm install && pm2 start server.js --name voting-backend --env production || pm2 restart voting-backend --env production

if [ -f "../ml-service/requirements.txt" ]; then
  echo "[deploy] ML service dependencies are expected to be installed separately on the target host"
fi

echo "[deploy] Deployment script completed"
