# Log Rotation Guide

## Recommended locations
- logs/backend/: backend process logs (PM2)
- logs/ml/: ML service logs (Gunicorn)
- logs/nginx/: web server access/error logs

## Log file structure
```
logs/
├── backend/
│   ├── combined.log
│   ├── out.log
│   ├── error.log
│   └── .gitkeep
├── ml/
│   ├── access.log
│   ├── error.log
│   └── .gitkeep
├── nginx/
│   ├── voting_access.log
│   ├── voting_error.log
│   └── .gitkeep
└── LOG_ROTATION_GUIDE.md
```

## Logrotate configuration for backend
Create `/etc/logrotate.d/voting-backend`:
```
/home/ubuntu/voting-system/logs/backend/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0644 ubuntu ubuntu
    sharedscripts
    postrotate
        pm2 reload voting-backend
    endscript
}
```

## Logrotate configuration for ML service
Create `/etc/logrotate.d/voting-ml`:
```
/home/ubuntu/voting-system/logs/ml/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0644 ubuntu ubuntu
    sharedscripts
    postrotate
        systemctl reload gunicorn
    endscript
}
```

## Logrotate configuration for Nginx
Nginx typically has its own logrotate configuration in `/etc/logrotate.d/nginx`. Ensure it includes:
```
/var/log/nginx/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0640 www-data adm
    sharedscripts
    postrotate
        [ -f /var/run/nginx.pid ] && kill -USR1 `cat /var/run/nginx.pid`
    endscript
}
```

## Suggested rotation approach
- Use logrotate for Nginx and application logs.
- Retain compressed archives for 7-30 days depending on audit requirements.
- Keep log retention consistent with security and compliance expectations.
- Monitor disk space usage with `df -h` and `du -sh logs/`.

## Why this is required
- Prevents disk growth and supports post-deployment troubleshooting.
- Ensures logs don't fill up the EC2 instance storage.
- Provides historical data for security audits and debugging.
