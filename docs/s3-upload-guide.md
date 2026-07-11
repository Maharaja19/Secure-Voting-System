# S3 Upload Guide

## Build the frontend
Run the Vite production build from the frontend directory.

```bash
cd frontend
npm install
npm run build
```

## Upload the build output
Upload the generated dist directory to the target S3 bucket.

```bash
aws s3 sync dist/ s3://your-voting-bucket --delete --cache-control "public, max-age=31536000, immutable"
```

## Set bucket policy for CloudFront access
Ensure the S3 bucket has a policy allowing CloudFront OAI access:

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

## CloudFront invalidation
After upload, invalidate the CloudFront cache.

```bash
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"
```

## Verify deployment
1. Check CloudFront distribution status
2. Test the frontend URL
3. Verify API calls are reaching the backend
4. Check browser console for errors

## Why this is required
- Makes the React frontend compatible with S3 static hosting and CloudFront distribution.
- Ensures proper caching headers for static assets.
- Provides secure access through CloudFront OAI instead of public S3 access.
