# Nginx Configuration Guide

## Reverse proxy behavior
- / -> React frontend static assets
- /api -> Express backend on port 5000
- /ml -> Flask ML service on port 5001

## Production hardening
- Enable gzip compression.
- Set security headers.
- Configure large file upload support.
- Prepare TLS termination path for HTTPS.

## Why this is required
- Keeps traffic routing simple and production-ready while preserving existing application routes.
