import multiprocessing
import os

# Server socket
bind = f"0.0.0.0:{os.getenv('PORT', '5001')}"
backlog = 2048

# Worker processes
workers = int(os.getenv('GUNICORN_WORKERS', '2'))
threads = int(os.getenv('GUNICORN_THREADS', '2'))
worker_class = 'sync'
worker_connections = 1000
max_requests = 1000
max_requests_jitter = 50

# Timeout settings
timeout = 120
graceful_timeout = 30
keepalive = 5

# Process naming
proc_name = 'voting-ml-service'

# Logging
accesslog = '/home/ubuntu/voting-system/logs/ml/access.log'
errorlog = '/home/ubuntu/voting-system/logs/ml/error.log'
loglevel = os.getenv('LOG_LEVEL', 'info')
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s" %(D)s'

# Server mechanics
daemon = False
pidfile = '/home/ubuntu/voting-system/ml-service/gunicorn.pid'
user = None
group = None
tmp_upload_dir = None

# SSL (if needed)
keyfile = None
certfile = None

# Process management
preload_app = False
sendfile = True
reuse_port = True
chdir = '/home/ubuntu/voting-system/ml-service'
