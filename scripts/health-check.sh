#!/usr/bin/env bash
set -euo pipefail

curl -fsS http://127.0.0.1:5000/api/health || true
curl -fsS http://127.0.0.1:5001/ml/health || true
