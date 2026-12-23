import multiprocessing
import os

# Base directory (ml-service) and project root directory
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)

# Server socket
# Loopback by default (backend on the same host). Set ML_BIND_HOST to a private
# interface only if the backend runs elsewhere; never expose this publicly.
bind = f"{os.getenv('ML_BIND_HOST', '127.0.0.1')}:{os.getenv('PORT', '5001')}"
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
log_dir = os.getenv('LOG_DIR', os.path.join(PROJECT_ROOT, 'logs', 'ml'))
try:
    os.makedirs(log_dir, exist_ok=True)
except Exception:
    pass

accesslog = os.getenv('GUNICORN_ACCESS_LOG', os.path.join(log_dir, 'access.log'))
errorlog = os.getenv('GUNICORN_ERROR_LOG', os.path.join(log_dir, 'error.log'))
loglevel = os.getenv('LOG_LEVEL', 'info')
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s" %(D)s'

# Server mechanics
daemon = False
pidfile = os.getenv('GUNICORN_PID_FILE', os.path.join(BASE_DIR, 'gunicorn.pid'))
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
chdir = os.getenv('GUNICORN_CHDIR', BASE_DIR)

