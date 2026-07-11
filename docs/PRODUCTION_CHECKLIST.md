# Production Checklist

- Verify environment variables are present before deployment.
- Confirm MongoDB Atlas network access.
- Verify Google OAuth redirect URIs.
- Ensure S3 bucket and CloudFront settings are ready.
- Validate health checks for API and ML endpoints.
- Re-check Nginx, PM2, and Gunicorn processes after deployment.

Why this is required
- Provides a final validation pass that is independent of application code changes.
