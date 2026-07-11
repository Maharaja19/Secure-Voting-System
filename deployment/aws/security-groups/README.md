# Security Groups Configuration Guide

## Purpose
Document the network ingress and egress rules needed for production deployment of the Secure Campus Voting System.

## Security Group Architecture

### 1. EC2 Instance Security Group
**Name**: `voting-system-ec2-sg`

#### Inbound Rules
| Type | Protocol | Port Range | Source | Description |
|------|----------|------------|--------|-------------|
| SSH | TCP | 22 | Your IP CIDR or Bastion SG | SSH access for administration |
| HTTP | TCP | 80 | 0.0.0.0/0 | HTTP for Let's Encrypt SSL |
| HTTPS | TCP | 443 | 0.0.0.0/0 | HTTPS for web traffic |
| Custom TCP | TCP | 5000 | sg-xxxxxxxx (Nginx SG) or 127.0.0.1 | Backend API (local only) |
| Custom TCP | TCP | 5001 | sg-xxxxxxxx (Nginx SG) or 127.0.0.1 | ML Service (local only) |

#### Outbound Rules
| Type | Protocol | Port Range | Destination | Description |
|------|----------|------------|-------------|-------------|
| All Traffic | All | All | 0.0.0.0/0 | All outbound traffic for MongoDB Atlas, APIs |

### 2. MongoDB Atlas Whitelist
Add the following to MongoDB Atlas Network Access:
- **IP Address**: EC2 instance public IP or Elastic IP
- **Security Group**: EC2 security group ID (recommended)
- **Description**: Voting System EC2 Instance

### 3. Optional: Load Balancer Security Group
If using AWS ALB/ELB:
**Name**: `voting-system-alb-sg`

#### Inbound Rules
| Type | Protocol | Port Range | Source | Description |
|------|----------|------------|--------|-------------|
| HTTP | TCP | 80 | 0.0.0.0/0 | HTTP traffic |
| HTTPS | TCP | 443 | 0.0.0.0/0 | HTTPS traffic |

#### Outbound Rules
| Type | Protocol | Port Range | Destination | Description |
|------|----------|------------|-------------|-------------|
| Custom TCP | TCP | 5000 | EC2 SG | Backend API |
| Custom TCP | TCP | 5001 | EC2 SG | ML Service |

## Security Best Practices

### 1. Principle of Least Privilege
- Only allow necessary ports
- Use specific IP ranges instead of 0.0.0.0/0 where possible
- Restrict SSH access to known IPs
- Use security group references instead of IP addresses where possible

### 2. Regular Auditing
- Review security group rules monthly
- Remove unused rules
- Monitor for unauthorized changes via CloudTrail
- Use AWS Config to track changes

### 3. Network ACLs (Optional)
- Add additional layer of security with Network ACLs
- Default deny all, then allow specific traffic
- Use stateless rules for additional control

### 4. VPC Configuration
- Place EC2 instance in private subnet if possible
- Use NAT gateway for outbound traffic
- Separate subnets for different tiers (web, app, data)

## Security Group Creation via AWS CLI

### Create EC2 Security Group
```bash
aws ec2 create-security-group \
  --group-name voting-system-ec2-sg \
  --description "Security group for Voting System EC2 instance" \
  --vpc-id YOUR_VPC_ID
```

### Add Inbound Rules
```bash
# SSH
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxxxxx \
  --protocol tcp \
  --port 22 \
  --cidr YOUR_IP/32

# HTTP
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxxxxx \
  --protocol tcp \
  --port 80 \
  --cidr 0.0.0.0/0

# HTTPS
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxxxxx \
  --protocol tcp \
  --port 443 \
  --cidr 0.0.0.0/0
```

## Why This Is Required
- Reduces attack surface by restricting network access
- Ensures only necessary traffic can reach the application
- Provides network-level security for the voting system
- Enables compliance with security best practices
- Protects against unauthorized access to sensitive ports
