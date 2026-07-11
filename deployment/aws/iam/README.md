# IAM Roles and Policies Guide

## Purpose
Document least-privilege IAM roles for deployment automation and runtime access for the Secure Campus Voting System.

## EC2 Instance Role

### Role Name
`voting-system-ec2-role`

### Trust Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "ec2.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

### Attached Policies

#### 1. S3 Access Policy (for uploads)
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::your-voting-uploads-bucket",
        "arn:aws:s3:::your-voting-uploads-bucket/*"
      ]
    }
  ]
}
```

#### 2. CloudWatch Logs Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents",
        "logs:DescribeLogStreams"
      ],
      "Resource": [
        "arn:aws:logs:*:*:*"
      ]
    }
  ]
}
```

#### 3. SES Policy (if using AWS for email)
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:SendRawEmail"
      ],
      "Resource": "*"
    }
  ]
}
```

## Deployment Role

### Role Name
`voting-system-deployment-role`

### Trust Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::YOUR_ACCOUNT_ID:user/YOUR_DEPLOYMENT_USER"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

### Attached Policies

#### 1. S3 Deployment Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket",
        "s3:PutObjectAcl"
      ],
      "Resource": [
        "arn:aws:s3:::your-voting-bucket",
        "arn:aws:s3:::your-voting-bucket/*"
      ]
    }
  ]
}
```

#### 2. CloudFront Invalidation Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudfront:CreateInvalidation",
        "cloudfront:GetInvalidation",
        "cloudfront:ListInvalidations"
      ],
      "Resource": [
        "arn:aws:cloudfront::*:distribution/YOUR_DISTRIBUTION_ID"
      ]
    }
  ]
}
```

## Security Best Practices

### 1. Never Embed Credentials
- Do not commit AWS access keys to source code
- Use IAM roles for EC2 instances
- Use environment variables for deployment credentials
- Rotate credentials regularly

### 2. Principle of Least Privilege
- Grant only necessary permissions
- Use specific resource ARNs instead of wildcards
- Regularly audit IAM permissions
- Remove unused roles and policies

### 3. MFA for IAM Users
- Enable MFA for all IAM users with console access
- Use hardware MFA devices for root account
- Require MFA for sensitive operations

### 4. IAM Access Analyzer
- Enable IAM Access Analyzer to identify unintended access
- Review findings regularly
- Implement recommended changes

## Why This Is Required
- Keeps AWS access scoped to the minimum required permissions
- Supports safer automation without hardcoded credentials
- Enables proper separation of concerns between runtime and deployment
- Provides auditability through CloudTrail
- Reduces security risk by following AWS best practices
