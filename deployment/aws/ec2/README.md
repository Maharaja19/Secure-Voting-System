# EC2 Deployment Guide

## Purpose
Document the Ubuntu 24.04 EC2 instance requirements and runtime expectations for the Secure Campus Voting System.

## Recommended Configuration

### Instance Specifications
- **Instance type**: t3.medium or larger (2 vCPU, 4GB RAM minimum)
- **OS**: Ubuntu 24.04 LTS
- **Storage**: 20 GiB minimum, SSD-backed (GP3)
- **Security group**: Allow 22 (SSH), 80 (HTTP), 443 (HTTPS)
- **Elastic IP**: Attach for stable public access
- **IAM role**: EC2 instance role with S3/CloudWatch permissions

### System Requirements
- Node.js 18.x or higher
- Python 3.10 or higher
- Nginx 1.24 or higher
- PM2 (Node process manager)
- Gunicorn (Python WSGI server)
- MongoDB Atlas connection

## Security Group Configuration

### Inbound Rules
- **SSH (22)**: From your IP only (or bastion host)
- **HTTP (80)**: From 0.0.0.0/0 (for Let's Encrypt)
- **HTTPS (443)**: From 0.0.0.0/0
- **Custom (5000)**: From Nginx/local only (backend)
- **Custom (5001)**: From Nginx/local only (ML service)

### Outbound Rules
- All traffic to 0.0.0.0/0 (for MongoDB Atlas, external APIs)

## Initial Server Setup

### 1. Update System
```bash
sudo apt update && sudo apt upgrade -y
```

### 2. Install Dependencies
```bash
# Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Python and build tools
sudo apt install -y python3 python3-pip python3-venv build-essential

# Nginx
sudo apt install -y nginx

# PM2
sudo npm install -g pm2
```

### 3. Create Directory Structure
```bash
sudo mkdir -p /home/ubuntu/voting-system
sudo chown -R ubuntu:ubuntu /home/ubuntu/voting-system
cd /home/ubuntu/voting-system
mkdir -p logs/backend logs/ml logs/nginx uploads reports
```

### 4. Configure Firewall
```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## IAM Role for EC2

Create an IAM role with the following permissions:
- S3 read/write access for uploads
- CloudWatch logs for monitoring
- (Optional) SES for email sending

## Why This Is Required
- Ensures the instance is provisioned with enough resources for Node.js, Python, Nginx, and PM2/Gunicorn
- Provides a standardized baseline for production deployment
- Enables proper security through security groups and IAM roles
- Supports the multi-service architecture (backend + ML service + Nginx)
