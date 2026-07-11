# CloudFront Distribution Guide

## Purpose
Document the CDN distribution strategy for the S3-hosted frontend with SPA support.

## Distribution Configuration

### Origin Settings
- **Origin Domain Name**: your-voting-bucket.s3.amazonaws.com
- **Origin Path**: (leave blank)
- **Origin Access**: Legacy Access Identities (OAI) or Origin Access Control (OAC)
- **Origin SSL Protocols**: TLSv1.2
- **Origin Protocol Policy**: HTTPS Only

### Default Cache Behavior Settings
- **Viewer Protocol Policy**: Redirect HTTP to HTTPS
- **Allowed HTTP Methods**: GET, HEAD, OPTIONS
- **Cached HTTP Methods**: GET, HEAD
- **Cache Policy**: CachingOptimized
- **Origin Request Policy**: CORS-S3Origin (if needed)
- **Compress Objects**: Yes
- **Field Level Encryption**: Disabled

### SPA-Specific Settings
- **TTL**: 
  - Default: 86400 seconds (24 hours)
  - Min: 0 seconds
  - Max: 31536000 seconds (1 year)
- **Forward Cookies**: None
- **Forward Query Strings**: Yes (for React Router)
- **Smooth Streaming**: No

### Error Pages
Create custom error responses for SPA routing:
- **403 Error**: 
  - Response Code: 200
  - Response Page Path: /index.html
- **404 Error**:
  - Response Code: 200
  - Response Page Path: /index.html
- **503 Error**:
  - Response Code: 200
  - Response Page Path: /index.html

### SSL/TLS Certificate
- **Custom SSL Certificate**: Request ACM certificate for your domain
- **Minimum Protocol Version**: TLSv1.2_2021
- **Support Security Protocols**: TLSv1.2 and TLSv1.3
- **Default Root Object**: index.html

### Price Class
- **Price Class**: Use only if targeting specific regions
- **Default**: Use all edge locations (best performance)

### WAF (Optional)
- Enable AWS WAF for additional security
- Add rules for rate limiting, SQL injection protection, etc.

## Distribution Validation

### Test Distribution
```bash
# Check distribution status
aws cloudfront get-distribution --id YOUR_DISTRIBUTION_ID

# Wait for deployment
aws cloudfront wait distribution-deployed --id YOUR_DISTRIBUTION_ID
```

### Invalidate Cache
```bash
# Full invalidation
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"

# Specific paths
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/index.html" "/assets/*"
```

## Why This Is Required
- Provides static asset acceleration through global edge locations
- Handles SPA routing by redirecting 403/404 to index.html
- Enables HTTPS with ACM certificates
- Reduces load on S3 and improves user experience
- Provides DDoS protection through AWS Shield Standard
