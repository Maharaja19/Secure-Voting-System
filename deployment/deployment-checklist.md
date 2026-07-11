# Deployment Checklist

1. Provision MongoDB Atlas cluster and configure network access.
2. Create EC2 Ubuntu 24.04 instance and attach an Elastic IP.
3. Install system packages for Node.js, Python, Nginx, PM2, and Gunicorn.
4. Clone repository and install backend dependencies.
5. Install ML service dependencies and verify Python environment.
6. Configure environment variables from deployment/production.env.example.
7. Build the frontend and upload static assets to S3.
8. Configure CloudFront distribution for S3 and custom domain.
9. Configure Nginx reverse proxy for frontend, backend, and ML service.
10. Start backend, ML service, and Nginx with PM2/Gunicorn.
11. Run health checks for /api/health and /ml/health.
12. Complete DNS and SSL validation.

Why this is required
- Provides an ordered, low-risk deployment sequence for production.
- Reduces manual mistakes by documenting sequence and prerequisites.
