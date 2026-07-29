# AWS Deployment Guide

## Complete Deployment Sequence

This document outlines the exact deployment sequence for the Secure Campus Voting System on AWS.

## Phase 1: MongoDB Atlas Setup

### 1.1 Create MongoDB Atlas Cluster
- Log in to MongoDB Atlas
- Create a new cluster (M10 or higher for production)
- Select region closest to your EC2 instance
- Enable cluster tier and backup options

### 1.2 Configure Database Access
- Create database user with read/write permissions
- Use strong password (store in password manager)
- Note connection string with SRV

### 1.3 Network Access Configuration
- Add EC2 instance public IP to IP whitelist
- Or add security group ID to whitelist (recommended)
- Test connectivity from EC2 instance

### 1.4 Create Database
- Connect to MongoDB Atlas
- Create database: `voting-system`
- Collections will be created automatically by the application

**Estimated Time**: 30 minutes

---

## Phase 2: EC2 Instance Setup

### 2.1 Launch EC2 Instance
- Go to AWS EC2 Console
- Launch Ubuntu 24.04 LTS AMI
- Select instance type: t3.medium or larger
- Configure security group (see security-groups/README.md)
- Attach IAM role (see iam/README.md)
- Allocate and associate Elastic IP
- Launch instance

### 2.2 Initial Server Configuration
```bash
# SSH into instance
ssh ubuntu@YOUR_ELASTIC_IP

# Update system
sudo apt update && sudo apt upgrade -y

# Install dependencies
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs python3 python3-pip python3-venv build-essential nginx

# Install PM2
sudo npm install -g pm2

# Create directory structure
sudo mkdir -p /home/ubuntu/voting-system
sudo chown -R ubuntu:ubuntu /home/ubuntu/voting-system
cd /home/ubuntu/voting-system
mkdir -p logs/backend logs/ml logs/nginx uploads reports
```

### 2.3 Configure Firewall
```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

**Estimated Time**: 45 minutes

---

## Phase 3: Deploy Application Code

### 3.1 Clone Repository
```bash
cd /home/ubuntu/voting-system
git clone YOUR_REPOSITORY_URL .
```

### 3.2 Install Backend Dependencies
```bash
cd backend
npm install --production
```

### 3.3 Configure Backend Environment
```bash
cp .env.example .env
nano .env
# Update with production values:
# - MONGO_URI
# - JWT_SECRET
# - SESSION_SECRET
# - CLIENT_URL
# - GOOGLE_CLIENT_ID
# - GOOGLE_CLIENT_SECRET
# - GOOGLE_CALLBACK_URL
# - EMAIL configuration
# - FACE_RECOGNITION_API_URL
```

### 3.4 Install ML Service Dependencies
```bash
cd ../ml-service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 3.5 Configure ML Service Environment
```bash
cp .env.example .env
nano .env
# Update with production values:
# - BACKEND_URL
# - ALLOWED_ORIGINS
# - GUNICORN_WORKERS
```

**Estimated Time**: 30 minutes

---

## Phase 4: Configure PM2 for Backend

### 4.1 Start Backend with PM2
```bash
cd /home/ubuntu/voting-system/backend
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### 4.2 Verify Backend
```bash
pm2 status
pm2 logs voting-backend
curl http://127.0.0.1:5000/api/health
```

**Estimated Time**: 10 minutes

---

## Phase 5: Configure Gunicorn for ML Service

### 5.1 Create Systemd Service
```bash
sudo nano /etc/systemd/system/voting-ml.service
```

Add content:
```ini
[Unit]
Description=Voting System ML Service
After=network.target

[Service]
User=ubuntu
Group=ubuntu
WorkingDirectory=/home/ubuntu/Voting-System/ml-service
Environment="PATH=/home/ubuntu/Voting-System/ml-service/venv/bin"
ExecStart=/home/ubuntu/Voting-System/ml-service/venv/bin/gunicorn -c gunicorn.conf.py face_api:app
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

### 5.2 Start ML Service
```bash
sudo systemctl daemon-reload
sudo systemctl enable voting-ml
sudo systemctl start voting-ml
sudo systemctl status voting-ml
```

### 5.3 Verify ML Service
```bash
curl http://127.0.0.1:5001/health
```

**Estimated Time**: 15 minutes

---

## Phase 6: Configure Nginx

### 6.1 Copy Nginx Configuration
```bash
sudo cp /home/ubuntu/voting-system/nginx/production.conf /etc/nginx/sites-available/voting-system
sudo ln -s /etc/nginx/sites-available/voting-system /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
```

### 6.2 Update Domain in Configuration
```bash
sudo nano /etc/nginx/sites-available/voting-system
# Replace your-domain.example.com with actual domain
```

### 6.3 Test and Restart Nginx
```bash
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx
```

### 6.4 Verify Nginx
```bash
curl http://localhost/health
```
Note: This is for local testing on the EC2 instance. For production, use the CloudFront URL.

**Estimated Time**: 10 minutes

---

## Phase 7: SSL Certificate with Let's Encrypt

### 7.1 Install Certbot
```bash
sudo apt install certbot python3-certbot-nginx -y
```

### 7.2 Obtain SSL Certificate
```bash
sudo certbot --nginx -d your-domain.example.com
```

### 7.3 Verify SSL
```bash
curl https://your-domain.example.com/health
```

### 7.4 Setup Auto-Renewal
```bash
sudo certbot renew --dry-run
```

**Estimated Time**: 15 minutes

---

## Phase 8: Build and Deploy Frontend

### 8.1 Build Frontend Locally
```bash
cd /home/ubuntu/voting-system/frontend
npm install
cp .env.example .env.production
nano .env.production
# Update VITE_API_URL with production backend URL
npm run build
```

### 8.2 Create S3 Bucket
```bash
aws s3 mb s3://your-voting-bucket --region us-east-1
```

### 8.3 Configure S3 Bucket
- Enable versioning
- Enable server-side encryption
- Set up CloudFront OAI
- Add bucket policy (see s3/README.md)

### 8.4 Upload to S3
```bash
aws s3 sync dist/ s3://your-voting-bucket --delete --cache-control "public, max-age=31536000, immutable"
```

**Estimated Time**: 20 minutes

---

## Phase 9: Configure CloudFront

### 9.1 Create CloudFront Distribution
- Origin: S3 bucket
- Origin Access: OAI
- Viewer Protocol: Redirect HTTP to HTTPS
- Default Root Object: index.html
- Error Pages: Configure 403/404 to /index.html
- SSL Certificate: ACM certificate for your domain

### 9.2 Wait for Deployment
```bash
aws cloudfront wait distribution-deployed --id YOUR_DISTRIBUTION_ID
```

### 9.3 Update DNS
- Point your domain's CNAME to CloudFront distribution URL
- Wait for DNS propagation

### 9.4 Test Frontend
```bash
curl https://your-domain.example.com
```

**Estimated Time**: 30 minutes

---

## Phase 10: Final Verification

### 10.1 Health Checks
```bash
# Backend
curl https://your-backend-domain.example.com/api/health

# ML Service (via Nginx)
curl https://your-backend-domain.example.com/ml/health

# Frontend
curl https://your-domain.example.com
```

### 10.2 Test Complete Flow
1. Access frontend URL
2. Test commissioner login
3. Test voter login
4. Test face verification
5. Test election creation
6. Test voting

### 10.3 Monitor Logs
```bash
# Backend logs
pm2 logs voting-backend

# ML service logs
sudo journalctl -u voting-ml -f

# Nginx logs
sudo tail -f /var/log/nginx/voting_access.log
```

**Estimated Time**: 30 minutes

---

## Phase 11: Setup Monitoring and Alerts

### 11.1 CloudWatch Logs
- Install CloudWatch agent on EC2
- Configure log groups for backend, ML service, Nginx
- Set up log retention policies

### 11.2 CloudWatch Alarms
- CPU utilization > 80%
- Memory utilization > 90%
- Disk space < 10%
- Application error rate

### 11.3 Backup Strategy
- MongoDB Atlas automated backups
- S3 versioning for frontend
- Regular EC2 snapshots (optional)

**Estimated Time**: 45 minutes

---

## Total Estimated Deployment Time

**Minimum**: 4 hours
**Recommended**: 6-8 hours (with testing and verification)
**First-time deployment**: Allow 1-2 days for thorough testing

---

## Rollback Procedure

If any step fails:
1. Stop at current step
2. Verify previous step is working
3. Check logs for errors
4. Fix issue and retry
5. If critical failure, revert to previous stable state

---

## Post-Deployment Checklist

- [ ] All health checks passing
- [ ] SSL certificate valid
- [ ] Frontend accessible via CloudFront
- [ ] Backend API responding
- [ ] ML service responding
- [ ] MongoDB connection stable
- [ ] Email sending working
- [ ] Face verification working
- [ ] Google OAuth working
- [ ] Logs being collected
- [ ] Monitoring configured
- [ ] Backup strategy in place
- [ ] Security groups verified
- [ ] IAM roles verified

## Overview
This guide captures the production deployment preparation for the Secure Campus Voting System.

## Components
- Frontend: Vite + React static assets served from S3 and CloudFront.
- Backend: Express API deployed on EC2 with PM2 and Nginx.
- ML service: Python/Flask/face recognition service deployed behind Gunicorn on EC2.
- Database: MongoDB Atlas.

## Production notes
- Keep secrets in EC2 environment variables or AWS Systems Manager Parameter Store.
- Use CloudFront only for the frontend static assets; do not place the API behind S3.
- Keep the app logic unchanged; only infrastructure and deployment configuration are adjusted.

## Why this is required
- Gives operators an AWS-specific deployment narrative without changing application code.
