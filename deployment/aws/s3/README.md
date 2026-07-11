# S3 Hosting Guide

## Purpose
Document the static asset hosting strategy for the Vite frontend using AWS S3 and CloudFront.

## S3 Bucket Configuration

### Bucket Creation
```bash
aws s3 mb s3://your-voting-bucket --region us-east-1
```

### Bucket Settings
- **Block Public Access**: Enabled (access via CloudFront OAI only)
- **Versioning**: Enabled (for rollback capability)
- **Server-Side Encryption**: AES-256 or KMS
- **Logging**: Enabled (to separate bucket)
- **Object Lock**: Disabled (not needed for static assets)

### Bucket Policy for CloudFront OAI
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowCloudFrontAccess",
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::cloudfront:user/CloudFront Origin Access Identity YOUR_OAI_ID"
      },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::your-voting-bucket/*"
    }
  ]
}
```

### CORS Configuration (if needed for direct access)
```json
{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET"],
      "AllowedOrigins": ["https://your-domain.example.com"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3600
    }
  ]
}
```

## Build and Upload Workflow

### 1. Build the Frontend
```bash
cd frontend
npm install
npm run build
```

### 2. Upload to S3
```bash
aws s3 sync dist/ s3://your-voting-bucket --delete --cache-control "public, max-age=31536000, immutable"
```

### 3. Invalidate CloudFront Cache
```bash
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"
```

## S3 Bucket for Uploads (Optional)

If using S3 for file uploads instead of local storage:
- Create separate bucket: `your-voting-uploads-bucket`
- Configure with appropriate IAM policies
- Enable server-side encryption
- Set lifecycle policies for old files

## Why This Is Required
- Keeps the frontend artifacts separate from the application code
- Supports CloudFront CDN delivery for global performance
- Provides secure access through CloudFront OAI instead of public S3
- Enables easy rollback with versioning
- Reduces EC2 load by serving static assets from S3/CloudFront
