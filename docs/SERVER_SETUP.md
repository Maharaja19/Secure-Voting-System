# Server Setup Guide

## Required packages
- Node.js 20+
- Python 3.10+
- Nginx
- PM2
- Gunicorn
- Git
- Build-essential and libjpeg-dev for OpenCV/face_recognition

## Suggested host layout
- /var/www/html: frontend assets
- /home/ubuntu/voting-system: application source
- /opt/voting-system/logs: runtime logs

## Why this is required
- Establishes the EC2 host requirements and runtime layout needed for production deployment.
