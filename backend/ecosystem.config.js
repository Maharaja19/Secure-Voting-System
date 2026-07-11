module.exports = {
  apps: [
    {
      name: 'voting-backend',
      script: 'server.js',
      cwd: '/home/ubuntu/voting-system/backend',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      log_file: '/home/ubuntu/voting-system/logs/backend/combined.log',
      out_file: '/home/ubuntu/voting-system/logs/backend/out.log',
      error_file: '/home/ubuntu/voting-system/logs/backend/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000
      }
    }
  ]
};
