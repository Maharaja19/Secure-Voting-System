# Deployment Directory

Purpose
- Centralize AWS deployment assets for the Secure Campus Voting System.
- Keep production-ready scripts, environment templates, and operational docs separate from application code.

Contents
- deployment-checklist.md: phased deployment checklist.
- production.env.example: shared production variable template.
- aws/: AWS infrastructure guidance for EC2, S3, CloudFront, IAM, and security groups.
- ../nginx/: Nginx reverse proxy configuration templates.
- ../scripts/: deployment and operational shell scripts.
- ../docs/: deployment and operations documentation.

Why this is required
- Prevents mixing infrastructure automation with application logic.
- Creates a production deployment boundary that is easy to validate and hand off.
