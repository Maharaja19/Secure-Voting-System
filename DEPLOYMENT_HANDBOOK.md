# AI-Powered Secure Voting System

## Complete Deployment Handbook and Technical Documentation

**Project Name:** AI-Powered Secure Voting System  
**Developer:** Maharaja M  
**Version:** 1.0  
**Document Version:** 1.0  
**Last Updated:** July 12, 2026  
**Document Type:** Deployment Handbook & Technical Reference

---

## Table of Contents

### Section 1: Executive Overview
1.1 Project Overview
1.2 Technology Stack Summary
1.3 Deployment Objectives
1.4 Target Audience and Use Cases
1.5 Scope and Limitations

### Section 2: Technical Architecture
2.1 System Architecture Overview
2.2 Component Architecture
2.3 Data Flow Architecture
2.4 Security Architecture
2.5 Network Architecture
2.6 Technology Stack Details

### Section 3: AWS Infrastructure Setup
3.1 AWS Account Configuration
3.2 EC2 Instance Configuration
3.3 Security Groups Configuration
3.4 IAM Roles and Policies
3.5 S3 Bucket Configuration
3.6 CloudFront Distribution Setup
3.7 MongoDB Atlas Configuration
3.8 DNS Configuration

### Section 4: Server Configuration
4.1 Initial Server Setup
4.2 System Dependencies Installation
4.3 Node.js Environment Setup
4.4 Python Environment Setup
4.5 ML Dependencies Installation
4.6 Nginx Configuration
4.7 PM2 Configuration
4.8 Gunicorn Configuration
4.9 Firewall Configuration
4.10 SSL/TLS Configuration

### Section 5: Application Deployment
5.1 Actual Deployment Flow
5.2 Backend Deployment
5.3 ML Service Deployment
5.4 Frontend Deployment
5.5 Environment Configuration
5.6 Database Configuration
5.7 Authentication Configuration
5.8 Email Service Configuration

### Section 6: Integration and Testing
6.1 Service Integration
6.2 API Testing
6.3 Authentication Testing
6.4 Face Recognition Testing
6.5 End-to-End Testing
6.6 Performance Testing
6.7 Security Testing

### Section 7: Troubleshooting Guide
7.1 Common Deployment Issues
7.2 AWS Infrastructure Issues
7.3 Server Configuration Issues
7.4 Application Runtime Issues
7.5 Database Connectivity Issues
7.6 ML Service Issues
7.7 Network and DNS Issues
7.8 Performance Issues

### Section 8: Maintenance Procedures
8.1 Routine Maintenance Tasks
8.2 Log Management
8.3 Backup Procedures
8.4 Update Procedures
8.5 Scaling Procedures
8.6 Monitoring Procedures

### Section 9: Security Best Practices
9.1 Infrastructure Security
9.2 Application Security
9.3 Data Security
9.4 Network Security
9.5 Access Control
9.6 Compliance Requirements

### Section 10: Monitoring and Alerting
10.1 Health Monitoring
10.2 Performance Monitoring
10.3 Error Monitoring
10.4 Security Monitoring
10.5 Resource Monitoring
10.6 Alert Configuration

### Section 11: Backup and Recovery
11.1 Backup Strategy
11.2 Automated Backup Procedures
11.3 Manual Backup Procedures
11.4 Recovery Procedures
11.5 Disaster Recovery
11.6 Backup Verification

### Section 12: Performance Optimization
12.1 Application Optimization
12.2 Database Optimization
12.3 Network Optimization
12.4 Caching Strategy
12.5 Load Balancing
12.6 CDN Optimization

### Section 13: Scaling Strategy
13.1 Horizontal Scaling
13.2 Vertical Scaling
13.3 Auto-scaling Configuration
13.4 Database Scaling
13.5 ML Service Scaling

### Section 14: Operational Procedures
14.1 Deployment Procedures
14.2 Rollback Procedures
14.3 Emergency Procedures
14.4 Incident Response
14.5 Change Management

### Section 15: Documentation and References
15.1 Configuration Files Reference
15.2 Command Reference
15.3 API Reference
15.4 Useful Resources
15.5 Glossary
15.6 Appendices

---

## Section 1: Executive Overview

### 1.1 Project Overview

The AI-Powered Secure Voting System is a comprehensive full-stack web application designed to conduct secure, transparent, and accessible online elections. The system integrates advanced artificial intelligence capabilities for facial verification and liveness detection, ensuring the integrity of the voting process while maintaining user convenience.

**Key Features:**
- Role-based authentication system (Admin, Voter, Election Commissioner)
- Google OAuth integration for secure login
- AI-powered facial verification using deep learning
- Liveness detection to prevent spoofing attacks
- Real-time election management and monitoring
- Secure vote casting with blockchain-like audit trails
- Comprehensive reporting and analytics dashboard
- Multi-factor authentication support
- Email notifications and alerts
- Responsive web interface for all devices

**Business Value:**
- Eliminates physical voting infrastructure costs
- Reduces voting time from hours to minutes
- Provides instant results and analytics
- Ensures voter privacy while maintaining transparency
- Scalable from small organizations to national elections
- Accessibility features for differently-abled voters
- Audit trail for regulatory compliance

### 1.2 Technology Stack Summary

#### Frontend Layer
- **Framework:** React 18.x with Vite build tool
- **Styling:** TailwindCSS for utility-first styling
- **State Management:** React Context API + Hooks
- **HTTP Client:** Axios for API communication
- **Authentication:** JWT token management
- **Build Optimization:** Code splitting, lazy loading, tree shaking
- **Deployment:** Static hosting on AWS S3 with CloudFront CDN

#### Backend Layer
- **Runtime:** Node.js 18.x LTS
- **Framework:** Express.js 4.x
- **Authentication:** Passport.js with JWT strategy
- **Database:** MongoDB Atlas (cloud-hosted MongoDB)
- **ORM:** Mongoose for data modeling
- **Validation:** Joi for request validation
- **Security:** Helmet.js, CORS, rate limiting
- **Process Management:** PM2 for production process management
- **Logging:** Winston for structured logging

#### Machine Learning Layer
- **Framework:** Flask 2.x
- **Face Recognition:** face_recognition library (dlib-based)
- **Image Processing:** OpenCV (cv2)
- **Liveness Detection:** Custom deep learning models
- **Production Server:** Gunicorn WSGI server
- **Process Management:** PM2 wrapper for Gunicorn
- **Environment:** Python 3.10+ with virtual environment

#### Infrastructure Layer
- **Cloud Provider:** AWS (Amazon Web Services)
- **Compute:** EC2 t3.small (Ubuntu 24.04 LTS)
- **Storage:** S3 for static assets
- **CDN:** CloudFront for global content delivery
- **Database:** MongoDB Atlas (M0 free tier or higher)
- **Reverse Proxy:** Nginx
- **DNS:** DuckDNS for dynamic DNS
- **Version Control:** Git + GitHub
- **SSL/TLS:** Let's Encrypt (planned) or AWS ACM

#### Development Tools
- **Package Management:** npm (Node.js), pip (Python)
- **Version Control:** Git with GitHub
- **API Testing:** Postman collection
- **Code Quality:** ESLint, Prettier
- **Documentation:** Markdown with Mermaid diagrams

### 1.3 Deployment Objectives

The deployment objectives for the AI-Powered Secure Voting System are categorized into infrastructure, application, security, and operational goals.

#### Infrastructure Objectives
1. **High Availability:** Ensure 99.9% uptime for voting periods
2. **Global Accessibility:** Deploy content delivery network for low-latency access worldwide
3. **Scalability:** Architecture capable of handling 10,000+ concurrent voters
4. **Disaster Recovery:** Implement backup and recovery procedures with RPO < 1 hour
5. **Cost Optimization:** Utilize AWS free tier and cost-effective resource allocation

#### Application Objectives
1. **Secure Deployment:** Zero-trust security model with defense-in-depth
2. **Performance:** Sub-2-second response times for all critical operations
3. **Reliability:** Automatic failover and self-healing capabilities
4. **Maintainability:** Structured deployment with clear rollback procedures
5. **Monitoring:** Comprehensive observability with proactive alerting

#### Security Objectives
1. **Data Protection:** Encryption at rest and in transit
2. **Access Control:** Role-based access with principle of least privilege
3. **Audit Trail:** Complete logging of all voting operations
4. **Compliance:** Adherence to data protection regulations (GDPR, local laws)
5. **Vulnerability Management:** Regular security updates and patching

#### Operational Objectives
1. **Automation:** Automated deployment, scaling, and recovery procedures
2. **Documentation:** Comprehensive operational documentation and runbooks
3. **Training:** Clear procedures for operations team
4. **Testing:** Automated testing with continuous integration
5. **Support:** Clear escalation procedures and incident response

### 1.4 Target Audience and Use Cases

#### Primary Users
1. **System Administrators:** Responsible for deployment, maintenance, and monitoring
2. **Election Commissioners:** Manage elections, configure parameters, monitor results
3. **Voters:** Cast votes securely using facial verification
4. **Auditors:** Review election integrity and compliance

#### Use Cases
1. **University Elections:** Student council, departmental elections
2. **Corporate Governance:** Board elections, shareholder voting
3. **Government Elections:** Local government, municipal elections
4. **Organizational Voting:** NGO elections, cooperative society elections
5. **Referendums:** Public opinion polls, policy decisions

### 1.5 Scope and Limitations

#### In Scope
- Complete deployment of frontend, backend, and ML services
- AWS infrastructure configuration and management
- Security hardening and compliance
- Monitoring, logging, and alerting
- Backup and disaster recovery
- Performance optimization
- Documentation and operational procedures

#### Out of Scope
- Custom hardware development
- Mobile application development (web-responsive only)
- Blockchain integration (audit trail only)
- Biometric hardware integration (webcam only)
- Multi-language support (English only)
- Offline voting capabilities
- Physical polling place integration

#### Known Limitations
- ML service requires sufficient CPU/RAM for real-time processing
- Face recognition accuracy depends on lighting conditions
- Internet dependent (no offline mode)
- Single-region deployment (can be expanded to multi-region)
- Free tier MongoDB Atlas has connection limits
- DuckDNS domain (can be upgraded to custom domain)

---

## Section 2: Technical Architecture

### 2.1 System Architecture Overview

The AI-Powered Secure Voting System follows a microservices-inspired architecture with clear separation of concerns. The system is designed as a three-tier application with additional ML service layer.

```
┌─────────────────────────────────────────────────────────────┐
│                     User Layer                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   Desktop    │  │    Mobile    │  │    Tablet    │     │
│  │   Browser    │  │   Browser    │  │   Browser    │     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
└─────────┼──────────────────┼──────────────────┼────────────┘
          │                  │                  │
          └──────────────────┼──────────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                  Presentation Layer                         │
│              AWS CloudFront CDN + AWS S3                    │
│              (React Frontend - Static Hosting)              │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                   Application Layer                         │
│  ┌──────────────────┐      ┌──────────────────┐            │
│  │  Node.js Backend │      │  Flask ML Service│            │
│  │  (Express.js)    │      │  (Face Recognition)│          │
│  │  Port: 5000      │      │  Port: 5001       │          │
│  └────────┬─────────┘      └────────┬─────────┘            │
└───────────┼──────────────────────────┼──────────────────────┘
            │                          │
            └──────────┬───────────────┘
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer                                │
│              MongoDB Atlas (Cloud Database)                 │
│              - Users Collection                              │
│              - Elections Collection                          │
│              - Candidates Collection                        │
│              - Votes Collection                              │
│              - Audit Logs Collection                         │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Component Architecture

#### Frontend Component Architecture
```
frontend/
├── src/
│   ├── components/          # Reusable UI components
│   │   ├── common/         # Button, Input, Modal, etc.
│   │   ├── auth/           # Login, Register, OAuth
│   │   ├── election/       # Election cards, results
│   │   ├── voting/         # Voting interface
│   │   └── admin/          # Admin dashboard components
│   ├── pages/              # Page-level components
│   │   ├── Home.jsx
│   │   ├── Login.jsx
│   │   ├── Dashboard.jsx
│   │   ├── Voting.jsx
│   │   └── Admin.jsx
│   ├── context/            # React Context providers
│   │   ├── AuthContext.jsx
│   │   └── ElectionContext.jsx
│   ├── services/           # API service layer
│   │   ├── api.js
│   │   └── auth.js
│   ├── hooks/              # Custom React hooks
│   │   ├── useAuth.js
│   │   └── useElection.js
│   └── utils/              # Utility functions
│       ├── validators.js
│       └── formatters.js
```

#### Backend Component Architecture
```
backend/
├── config/                 # Configuration files
│   ├── database.js        # MongoDB connection
│   ├── passport.js        # Passport configuration
│   └── constants.js       # Application constants
├── controllers/            # Business logic controllers
│   ├── authController.js
│   ├── electionController.js
│   ├── voteController.js
│   └── adminController.js
├── middleware/             # Express middleware
│   ├── auth.js            # JWT authentication
│   ├── validation.js      # Request validation
│   ├── error.js           # Error handling
│   └── security.js        # Security headers
├── models/                 # Mongoose models
│   ├── User.js
│   ├── Election.js
│   ├── Candidate.js
│   └── Vote.js
├── routes/                 # API route definitions
│   ├── auth.js
│   ├── elections.js
│   ├── votes.js
│   └── admin.js
├── services/               # Business services
│   ├── emailService.js
│   ├── auditService.js
│   └── mlService.js       # ML service integration
└── server.js              # Express server entry point
```

#### ML Service Component Architecture
```
ml-service/
├── face_api.py             # Flask application entry point
├── liveness_detection.py   # Liveness detection algorithms
├── face_recognition.py     # Face recognition utilities
├── models/                 # ML model files (if any)
├── utils/                  # Utility functions
│   ├── image_processing.py
│   └── validators.py
├── config/                 # Configuration
│   └── settings.py
└── requirements.txt        # Python dependencies
```

### 2.3 Data Flow Architecture

#### Authentication Flow
```
User → Frontend → Google OAuth → Backend → JWT Token → Frontend
                  ↓
            Google OAuth Server
                  ↓
            OAuth Callback → Backend
```

#### Voting Flow
```
User → Frontend → Backend → MongoDB
       ↓            ↓
  Face Capture → ML Service → Face Verification
       ↓            ↓
  Liveness Check → ML Service → Liveness Verification
       ↓
  Vote Cast → Backend → MongoDB → Audit Log
```

#### Election Results Flow
```
Admin → Frontend → Backend → MongoDB Aggregation → Frontend
```

### 2.4 Security Architecture

#### Security Layers
1. **Network Security:** Security groups, firewall rules, SSL/TLS
2. **Application Security:** JWT tokens, rate limiting, input validation
3. **Data Security:** Encryption at rest, encryption in transit
4. **Access Control:** Role-based access control (RBAC)
5. **Audit Security:** Comprehensive logging and monitoring

#### Security Headers
```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Strict-Transport-Security: max-age=31536000; includeSubDomains
Content-Security-Policy: default-src 'self'
```

### 2.5 Network Architecture

#### Port Configuration
| Port | Service | Purpose | Access |
|------|---------|---------|--------|
| 22 | SSH | Server administration | Restricted (admin IP) |
| 80 | HTTP | Web traffic | Public (redirects to 443) |
| 443 | HTTPS | Secure web traffic | Public |
| 5000 | Backend API | Backend service | Localhost only |
| 5001 | ML Service | ML API | Localhost only |

#### Network Flow
```
Internet → CloudFront (443)
                    ↓
        ┌───────────┴───────────┐
        ↓                       ↓
    S3 (Frontend)          EC2 Backend (443)
                                ↓
                        ┌───────┴───────┐
                        ↓               ↓
                Backend (5000)    ML Service (5001)
                        ↓               ↓
                MongoDB Atlas (27017)  Local Processing
```

**CloudFront Behavior Configuration:**
- **Default (*)** → S3 Static Website (React Frontend)
- **/api/*** → Backend API (Express.js on EC2)
- **/ml/*** → ML Service (Flask on EC2)

### 2.6 Technology Stack Details

#### Frontend Technology Details

**React 18.x**
- Concurrent rendering for improved performance
- Automatic batching for reduced re-renders
- Suspense for code splitting and lazy loading
- Server Components (future upgrade path)

**Vite 4.x**
- Lightning-fast HMR (Hot Module Replacement)
- Native ES modules for faster development
- Optimized production builds with Rollup
- CSS code splitting and asset optimization

**TailwindCSS**
- Utility-first CSS framework
- JIT compiler for production builds
- Responsive design utilities
- Dark mode support

**Axios**
- Promise-based HTTP client
- Request/response interceptors
- Automatic JSON data transformation
- Request cancellation support

#### Backend Technology Details

**Express.js 4.x**
- Minimal and flexible Node.js web framework
- Middleware architecture for extensibility
- Robust routing system
- Easy integration with template engines

**Passport.js**
- Authentication middleware for Node.js
- Strategy-based authentication (Google OAuth, JWT)
- Session management
- Extensible plugin system

**Mongoose**
- MongoDB object modeling tool
- Schema validation and casting
- Middleware for pre/post hooks
- Query building and population

**PM2**
- Production process manager for Node.js
- Automatic application restart on crash
- Cluster mode for multi-core utilization
- Log management and monitoring

#### ML Technology Details

**Flask 2.x**
- Lightweight WSGI web framework
- Built-in development server
- Extensible with plugins
- RESTful request dispatching

**face_recognition**
- Simple face recognition library
- Built on dlib's state-of-the-art face recognition
- Face detection, encoding, and comparison
- Real-time processing capability

**OpenCV (cv2)**
- Computer vision and machine learning library
- Image processing and manipulation
- Face detection algorithms
- Video processing capabilities

**Gunicorn**
- Python WSGI HTTP Server
- Pre-fork worker model
- Automatic worker process management
- Graceful worker restart

---

## Section 3: AWS Infrastructure Setup

### 3.1 AWS Account Configuration

#### AWS Account Setup Prerequisites
1. **AWS Account Creation**
   - Navigate to https://aws.amazon.com/
   - Click "Create an AWS Account"
   - Provide email address and password
   - Choose "Personal" or "Professional" account type
   - Enter contact information
   - Verify identity (phone or credit card)
   - Select support plan (Basic/Developer/Business)

2. **IAM User Setup**
   - Create IAM user for deployment (not use root account)
   - Attach AdministratorAccess policy (for initial setup)
   - Enable MFA (Multi-Factor Authentication)
   - Generate access keys for programmatic access
   - Store credentials securely (AWS Secrets Manager or local)

3. **AWS Region Selection**
   - Choose region closest to target users (e.g., us-east-1, eu-west-1)
   - Consider data residency requirements
   - Verify service availability in selected region
   - Note region endpoint for configuration

#### AWS CLI Configuration
```bash
# Install AWS CLI
pip install awscli

# Configure AWS CLI
aws configure

# Enter credentials when prompted
AWS Access Key ID: [YOUR_ACCESS_KEY]
AWS Secret Access Key: [YOUR_SECRET_KEY]
Default region name: us-east-1
Default output format: json
```

#### Cost Management Setup
1. **Billing Alerts**
   - Navigate to AWS Billing Console
   - Set up budget alerts for monthly spend
   - Configure email notifications for cost thresholds
   - Enable cost anomaly detection

2. **Cost Optimization**
   - Enable AWS Free Tier tracking
   - Set up cost allocation tags
   - Configure AWS Cost Explorer
   - Review reserved instance options for long-term deployment

### 3.2 EC2 Instance Configuration

#### EC2 Instance Selection

**Initial Instance Type: t3.micro**
- vCPU: 2
- Memory: 1 GB
- Network: Up to 5 Gbps
- Storage: EBS only
- Cost: ~$0.0104/hour (us-east-1)

**Production Instance Type: t3.small**
- vCPU: 2
- Memory: 2 GB
- Network: Up to 5 Gbps
- Storage: EBS only
- Cost: ~$0.0208/hour (us-east-1)

**Rationale for Upgrade:**
- ML dependencies (dlib, OpenCV) require more memory
- Gunicorn workers need additional RAM
- PM2 cluster mode benefits from more memory
- System stability improved with 2 GB RAM

#### EC2 Instance Launch Steps

1. **Navigate to EC2 Console**
   - Go to AWS Console → EC2
   - Click "Launch Instance"

2. **Configure Instance Details**
   - **Name:** voting-system-production
   - **AMI:** Ubuntu Server 24.04 LTS (HVM)
   - **Instance Type:** t3.small
   - **Key Pair:** Create or select existing key pair
   - **Network Settings:**
     - VPC: Default VPC
     - Subnet: Default subnet
     - Auto-assign Public IP: Enable
     - Firewall (Security Group): Create new

3. **Configure Storage**
   - **Root Volume:** 20 GB gp3 (General Purpose SSD)
   - **Volume Type:** gp3 (cost-effective, balanced performance)
   - **IOPS:** 3000 (default for gp3)
   - **Throughput:** 125 MB/s (default for gp3)

4. **Advanced Details**
   - **IAM Instance Profile:** None (initially)
   - **Shutdown Behavior:** Stop
   - **Stop - Hibernate Behavior:** Disabled
   - **Enable Termination Protection:** Enable (prevent accidental deletion)
   - **Monitoring:** Enable detailed monitoring (additional cost)
   - **User Data:** (Leave blank for manual setup)

5. **Launch Instance**
   - Review configuration
   - Click "Launch Instance"
   - Wait for instance to initialize (2-3 minutes)
   - Note instance ID and public IP

#### Key Pair Management

**Create Key Pair:**
```bash
# In AWS Console EC2 → Key Pairs → Create Key Pair
- Name: Voting-System
- Type: RSA
- Format: .pem (for Linux/Mac) or .ppk (for Windows)
- Download and store securely
```

**Set Permissions (Linux/Mac):**
```bash
chmod 400 Voting-System.pem
```

**Connect to EC2:**
```bash
ssh -i Voting-System.pem ubuntu@<EC2-PUBLIC-IP>
```

#### Elastic IP Allocation (Optional but Recommended)

**Allocate Elastic IP:**
1. Navigate to EC2 → Network & Security → Elastic IPs
2. Click "Allocate Elastic IP address"
3. Select "Amazon's pool of IPv4 addresses"
4. Click "Allocate"
5. Associate with EC2 instance
6. Note: Elastic IP has cost when not associated with running instance

### 3.3 Security Groups Configuration

#### Security Group Creation

**Create Security Group:**
1. Navigate to EC2 → Network & Security → Security Groups
2. Click "Create security group"
3. Configure:
   - **Security group name:** voting-system-sg
   - **Description:** Security group for voting system
   - **VPC:** Default VPC

#### Inbound Rules Configuration

| Type | Protocol | Port Range | Source | Description |
|------|----------|------------|--------|-------------|
| SSH | TCP | 22 | Your IP/32 | SSH access from your IP only |
| HTTP | TCP | 80 | 0.0.0.0/0 | HTTP traffic (redirects to HTTPS) |
| HTTPS | TCP | 443 | 0.0.0.0/0 | HTTPS traffic |
| Custom TCP | TCP | 5000 | 127.0.0.1/32 | Backend API (localhost only) |
| Custom TCP | TCP | 5001 | 127.0.0.1/32 | ML Service (localhost only) |

**Security Best Practices:**
- Restrict SSH access to specific IP addresses
- Use 0.0.0.0/0 only for HTTP/HTTPS (required for public access)
- Backend and ML services accessible only via localhost
- Consider using AWS Systems Manager Session Manager instead of SSH

#### Outbound Rules Configuration

| Type | Protocol | Port Range | Destination | Description |
|------|----------|------------|-------------|-------------|
| All traffic | All | All | 0.0.0.0/0 | Allow all outbound traffic |

**Rationale:** Outbound traffic needed for:
- npm package downloads
- pip package downloads
- MongoDB Atlas connection
- Google OAuth requests
- Email service API calls
- System updates

### 3.4 IAM Roles and Policies

#### IAM Role for EC2 Instance

**Create IAM Role:**
1. Navigate to IAM → Roles → Create role
2. **Trusted entity:** AWS service → EC2
3. **Permissions:** Attach policies (see below)
4. **Role name:** voting-system-ec2-role

**Required Policies:**

1. **S3 Access (for frontend deployment):**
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
        "arn:aws:s3:::voting-system-frontend",
        "arn:aws:s3:::voting-system-frontend/*"
      ]
    }
  ]
}
```

2. **CloudFront Access (for cache invalidation):**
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
      "Resource": "*"
    }
  ]
}
```

**Attach Role to EC2:**
1. Navigate to EC2 → Instances
2. Select instance → Actions → Security → Modify IAM role
3. Select voting-system-ec2-role
4. Click "Update IAM role"

#### IAM User for Deployment

**Create Deployment User:**
1. Navigate to IAM → Users → Create user
2. **Username:** voting-system-deploy
3. **Access type:** Programmatic access
4. **Permissions:** Attach existing policy or create inline policy

**Deployment User Policy:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ec2:*",
        "s3:*",
        "cloudfront:*",
        "iam:PassRole"
      ],
      "Resource": "*"
    }
  ]
}
```

**Security Note:** This is a broad policy for initial deployment. For production, restrict to specific resources and actions following the principle of least privilege.

### 3.5 S3 Bucket Configuration

#### S3 Bucket Creation

**Create Bucket:**
1. Navigate to S3 → Create bucket
2. **Bucket name:** voting-system-frontend (must be globally unique)
3. **Region:** Same as EC2 instance
4. **Block Public Access settings:**
   - Uncheck "Block all public access"
   - Acknowledge warning
5. **Bucket Versioning:** Enable (for rollback capability)
6. **Default encryption:** Enable (Server-side encryption with AWS KMS)
7. **Create bucket**

#### Bucket Policy Configuration

**Static Website Hosting Policy:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::voting-system-frontend/*"
    }
  ]
}
```

**Apply Policy:**
1. Navigate to bucket → Permissions → Bucket Policy
2. Paste policy JSON
3. Click "Save changes"

#### Static Website Hosting

**Enable Static Website:**
1. Navigate to bucket → Properties → Static website hosting
2. Click "Edit"
3. **Static website hosting:** Enable
4. **Index document:** index.html
5. **Error document:** index.html (for SPA routing)
6. **Save changes**

**Note Endpoint:**
- Website endpoint: http://voting-system-frontend.s3-website-<region>.amazonaws.com
- This endpoint will be used as CloudFront origin

#### CORS Configuration (Optional)

**CORS Policy:**
```json
{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "HEAD"],
      "AllowedOrigins": ["*"],
      "ExposeHeaders": [],
      "MaxAgeSeconds": 3600
    }
  ]
}
```

### 3.6 CloudFront Distribution Setup

#### CloudFront Distribution Creation

**Create Distribution:**
1. Navigate to CloudFront → Create distribution
2. **Origin settings:**
   - **Origin Domain Name:** voting-system-frontend.s3-website-<region>.amazonaws.com
   - **Origin ID:** s3-website-origin
   - **S3 Bucket Access:** Yes use OAI (restrict access)
   - **Origin Access Identity:** Create new OAI
   - **Bucket Policy:** Update bucket policy automatically

3. **Default Cache Behavior Settings:**
   - **Viewer Protocol Policy:** Redirect HTTP to HTTPS
   - **Allowed HTTP Methods:** GET, HEAD
   - **Cached HTTP Methods:** GET, HEAD
   - **Compress Objects:** Yes
   - **Field-Level Encryption:** None

4. **Settings:**
   - **Price Class:** Use only US, Canada, Europe (or based on target audience)
   - **Alternate Domain Names (CNAMEs):** (Optional - for custom domain)
   - **Default Root Object:** index.html
   - **Standard Logging:** On (optional, for debugging)
   - **IPv6:** Enable (if needed)

5. **Create Distribution**

#### Additional Origin for Backend

**Add Custom Origin:**
1. Navigate to distribution → Origins → Create origin
2. **Origin Domain Name:** <EC2-PUBLIC-IP>
3. **Origin ID:** ec2-backend-origin
4. **Origin Protocol Policy:** HTTP Only (backend on port 80, Nginx handles SSL)
5. **Create origin**

#### Behavior Configuration

**Default Behavior (/*):**
- **Origin:** S3 website origin
- **Path Pattern:** Default (*)
- **Viewer Protocol Policy:** Redirect HTTP to HTTPS
- **Allowed HTTP Methods:** GET, HEAD, OPTIONS
- **Cached HTTP Methods:** GET, HEAD
- **Forward Cookies:** None
- **Forward Query Strings:** Yes (for SPA routing)

**API Behavior (/api/*):**
- **Origin:** EC2 backend origin
- **Path Pattern:** /api/*
- **Viewer Protocol Policy:** Redirect HTTP to HTTPS
- **Allowed HTTP Methods:** GET, HEAD, POST, PUT, DELETE, OPTIONS
- **Cached HTTP Methods:** None (don't cache API responses)
- **Forward Cookies:** All (for authentication)
- **Forward Query Strings:** Yes
- **TTL:** 0 (don't cache)

**ML Behavior (/ml/*):**
- **Origin:** EC2 backend origin
- **Path Pattern:** /ml/*
- **Viewer Protocol Policy:** Redirect HTTP to HTTPS
- **Allowed HTTP Methods:** GET, HEAD, POST, OPTIONS
- **Cached HTTP Methods:** None
- **Forward Cookies:** All
- **Forward Query Strings:** Yes
- **TTL:** 0

#### Distribution Deployment

**Wait for Deployment:**
- Distribution takes 15-30 minutes to deploy globally
- Status changes from "In Progress" to "Deployed"
- Note Distribution Domain Name: xxx.cloudfront.net

**Test Distribution:**
```bash
curl https://<distribution-id>.cloudfront.net
```

### 3.7 MongoDB Atlas Configuration

#### MongoDB Atlas Account Setup

**Create Atlas Account:**
1. Navigate to https://www.mongodb.com/cloud/atlas
2. Click "Start Free"
3. Register with email or Google OAuth
4. Verify email address
5. Select "Build a Cluster"

#### Cluster Creation

**Create Free Tier Cluster:**
1. **Cloud Provider:** AWS
2. **Region:** Same region as EC2 (e.g., us-east-1)
3. **Cluster Tier:** M0 Free (shared RAM, 512 MB storage)
4. **Cluster Name:** voting-system-cluster
5. Click "Create Cluster"

**Wait for Cluster Creation:**
- Cluster creation takes 5-10 minutes
- Status changes to "Available"

#### Database User Creation

**Create Database User:**
1. Navigate to Database Access → Add New Database User
2. **User Authentication:** Password
3. **Username:** voting-system-admin
4. **Password:** Generate strong password (store securely)
5. **Database User Privileges:** Read and write to any database
6. Click "Add User"

#### Network Access Configuration

**Whitelist IP Address:**
1. Navigate to Network Access → Add IP Address
2. **IP Address:** EC2 instance public IP (or 0.0.0.0/0 for all access)
3. **Comment:** EC2 instance IP
4. Click "Confirm"

**Security Note:** For production, use VPC peering or AWS PrivateLink to connect EC2 to Atlas without exposing to public internet.

#### Connection String

**Get Connection String:**
1. Navigate to Clusters → Connect
2. Choose "Connect your application"
3. Select Node.js version
4. Copy connection string

**Connection String Format:**
```
mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites= true&w=majority
```

**Update Backend .env:**
```
MONGODB_URI=mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority
```

### 3.8 DNS Configuration

#### DuckDNS Setup

**Create DuckDNS Subdomain:**
1. Navigate to https://www.duckdns.org/
2. Login with preferred OAuth provider (Google, GitHub, etc.)
3. **Subdomain:** securevote
4. **Domain:** duckdns.org (default)
5. Click "add subdomain"

#### Configure DuckDNS

**Update IP Address:**
1. Enter EC2 instance public IP in IP field
2. Click "update ip"
3. Verify subdomain resolves to IP:
```bash
ping d3uiapcq065by7.cloudfront.net
curl d3uiapcq065by7.cloudfront.net
```

#### Dynamic DNS Update (Optional)

**Install ddclient:**
```bash
sudo apt install ddclient
```

**Configure ddclient:**
```
protocol=duckdns
use=web, web=http://www.duckdns.org/update/<subdomain>/<token>
server=www.duckdns.org
ssl=yes
```

**Alternative: Cron Job**
```bash
# Add to crontab
*/5 * * * * curl "https://www.duckdns.org/update/<subdomain>/<token>/<ip>"
```

#### CloudFront CNAME Configuration

**Update CloudFront Distribution:**
1. Navigate to CloudFront → Distribution → Edit
2. **Alternate Domain Names (CNAMEs):** d3uiapcq065by7.cloudfront.net
3. **Save changes**
4. Wait for distribution to redeploy (15-30 minutes)

**SSL Certificate:**
- For DuckDNS, use Let's Encrypt or CloudFront custom SSL
- Free tier CloudFront includes default SSL certificate
- Custom domain requires SSL certificate in AWS Certificate Manager

---

## Section 4: Server Configuration

### 4.1 Initial Server Setup

#### Connect to EC2 Instance

**SSH Connection:**
```bash
ssh -i Voting-System.pem ubuntu@<EC2-PUBLIC-IP>
```

**Verify Connection:**
```bash
# Check current directory
pwd
# Expected output: /home/ubuntu

# List files
ls
# Expected output: Empty or minimal files

# Check system information
uname -a
# Expected output: Linux ubuntu-xenial 5.x.x-x-generic x86_64

# Check Ubuntu version
lsb_release -a
# Expected output: Ubuntu 24.04 LTS
```

#### System Update

**Update Package Lists:**
```bash
sudo apt update
```

**Upgrade Packages:**
```bash
sudo apt upgrade -y
```

**Remove Unused Packages:**
```bash
sudo apt autoremove -y
```

**Clean Package Cache:**
```bash
sudo apt autoclean
```

#### Set Timezone

**Check Current Timezone:**
```bash
timedatectl
```

**Set Timezone (example: UTC):**
```bash
sudo timedatectl set-timezone UTC
```

**Or set to local timezone:**
```bash
sudo timedatectl set-timezone America/New_York
```

#### Configure Hostname

**Set Hostname:**
```bash
sudo hostnamectl set-hostname voting-system
```

**Verify Hostname:**
```bash
hostname
# Expected output: voting-system
```

**Update /etc/hosts:**
```bash
sudo nano /etc/hosts
```

Add line:
```
127.0.1.1 voting-system
```

### 4.2 System Dependencies Installation

#### Install Build Essentials

**Install Build Tools:**
```bash
sudo apt install -y build-essential cmake
```

**Purpose:**
- build-essential: Compilers (gcc, g++) and build tools
- cmake: Build system generator for dlib compilation

#### Install Git

**Install Git:**
```bash
sudo apt install -y git
```

**Configure Git:**
```bash
git config --global user.name "Your Name"
git config --global user.email "your.email@example.com"
```

#### Install Node.js and npm

**Add NodeSource Repository:**
```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
```

**Install Node.js:**
```bash
sudo apt install -y nodejs
```

**Verify Installation:**
```bash
node --version
# Expected output: v18.x.x

npm --version
# Expected output: 9.x.x or higher
```

#### Install Python and pip

**Install Python 3:**
```bash
sudo apt install -y python3 python3-pip python3-venv
```

**Verify Installation:**
```bash
python3 --version
# Expected output: Python 3.10.x or higher

pip3 --version
# Expected output: pip 23.x.x or higher
```

#### Install Nginx

**Install Nginx:**
```bash
sudo apt install -y nginx
```

**Start Nginx:**
```bash
sudo systemctl start nginx
sudo systemctl enable nginx
```

**Verify Nginx:**
```bash
sudo systemctl status nginx
# Expected output: Active: active (running)

curl http://localhost
# Expected output: Nginx welcome page
```

#### Install PM2

**Install PM2 Globally:**
```bash
sudo npm install -g pm2
```

**Verify PM2:**
```bash
pm2 --version
# Expected output: 5.x.x or higher
```

#### Install Additional System Libraries

**Install ML Dependencies:**
```bash
sudo apt install -y libgl1 libglib2.0-0 libsm6 libxext6 libxrender1 libgomp1
```

**Purpose:**
- libgl1: OpenGL library for OpenCV
- libglib2.0-0: GLib library
- libsm6: X11 Session Management library
- libxext6: X11 extension library
- libxrender1: X11 rendering library
- libgomp1: GNU OpenMP library for parallel processing

### 4.3 Node.js Environment Setup

#### Create Application Directory

**Create Directory:**
```bash
sudo mkdir -p /var/www/voting-system
sudo chown ubuntu:ubuntu /var/www/voting-system
cd /var/www/voting-system
```

#### Clone Repository

**Clone Project:**
```bash
git clone https://github.com/yourusername/Voting-System.git .
```

**Or if using SSH:**
```bash
git clone git@github.com:yourusername/Voting-System.git .
```

**Verify Clone:**
```bash
ls
# Expected output: backend, frontend, ml-service, deployment, etc.
```

#### Backend Setup

**Navigate to Backend:**
```bash
cd backend
```

**Install Dependencies:**
```bash
npm install
```

**Create .env File:**
```bash
cp .env.example .env
nano .env
```

**Update .env with production values:**
```
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority
JWT_SECRET=<generate-strong-secret>
SESSION_SECRET=<generate-strong-secret>
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback
EMAIL_SERVICE=gmail
EMAIL_USER=<your-email>
EMAIL_PASSWORD=<your-app-password>
ML_SERVICE_URL=http://localhost:5001
```

**Generate Secrets:**
```bash
# Generate JWT secret
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate session secret
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4.4 Python Environment Setup

#### ML Service Setup

**Navigate to ML Service:**
```bash
cd /var/www/voting-system/ml-service
```

**Create Virtual Environment:**
```bash
python3 -m venv venv
```

**Activate Virtual Environment:**
```bash
source venv/bin/activate
```

**Verify Activation:**
```bash
which python
# Expected output: /var/www/voting-system/ml-service/venv/bin/python

python --version
# Expected output: Python 3.10.x or higher
```

#### Install Python Dependencies

**Install Requirements:**
```bash
pip install -r requirements.txt
```

**Expected Duration:** 30-45 minutes (due to dlib compilation)

**Monitor Installation:**
```bash
# In another terminal
htop
# Watch CPU and memory usage during compilation
```

### 4.5 ML Dependencies Installation

#### dlib Installation Challenge

**Problem:**
- dlib requires C++ compilation from source
- Compilation consumes high CPU (100%) and RAM (900MB+)
- Process may appear to hang but is actually compiling
- Compilation time: 20-30 minutes on t3.small

**Solution:**
- Be patient and wait for compilation to complete
- Monitor system resources using htop
- Ensure sufficient RAM (t3.small recommended)
- Do not interrupt the process

**Monitor Compilation:**
```bash
# Terminal 1: Installation
pip install dlib

# Terminal 2: Monitor
htop
# Watch for CPU usage at 100% and memory usage
```

#### face_recognition Installation

**Install face_recognition:**
```bash
pip install face_recognition
```

**Dependencies Installed Automatically:**
- dlib
- numpy
- Pillow
- face_recognition_models

#### OpenCV Installation

**Install OpenCV:**
```bash
pip install opencv-python
```

**System Libraries Required:**
```bash
sudo apt install -y libgl1 libglib2.0-0 libsm6 libxext6 libxrender1 libgomp1
```

#### Common ML Installation Issues

**Issue 1: ModuleNotFoundError: pkg_resources**
```bash
# Cause: Latest setuptools removed pkg_resources
# Solution: Downgrade setuptools
pip install "setuptools<81"
```

**Issue 2: ImportError: libGL.so.1**
```bash
# Cause: Missing OpenGL libraries
# Solution: Install system libraries
sudo apt install -y libgl1 libglib2.0-0 libsm6 libxext6 libxrender1 libgomp1
```

**Issue 3: dlib compilation fails**
```bash
# Cause: Insufficient RAM or build tools
# Solution: Ensure t3.small instance, install build-essential
sudo apt install -y build-essential cmake
# Upgrade to t3.small if using t3.micro
```

### 4.6 Nginx Configuration

#### Default Nginx Configuration

**Backup Default Configuration:**
```bash
sudo cp /etc/nginx/sites-available/default /etc/nginx/sites-available/default.backup
```

**Create Production Configuration:**
```bash
sudo nano /etc/nginx/sites-available/voting-system
```

**Production Configuration:**
```nginx
# Upstream servers
upstream backend {
    server localhost:5000;
}

upstream ml_service {
    server localhost:5001;
}

# Rate limiting zone
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;

# HTTP server - redirect to HTTPS
server {
    listen 80;
    server_name d3uiapcq065by7.cloudfront.net;

    # Redirect all HTTP traffic to HTTPS
    return 301 https://$server_name$request_uri;
}

# HTTPS server
server {
    listen 443 ssl http2;
    server_name d3uiapcq065by7.cloudfront.net;

    # SSL configuration (to be added after certificate acquisition)
    # ssl_certificate /etc/letsencrypt/live/d3uiapcq065by7.cloudfront.net/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/d3uiapcq065by7.cloudfront.net/privkey.pem;
    # ssl_protocols TLSv1.2 TLSv1.3;
    # ssl_ciphers HIGH:!aNULL:!MD5;

    # Security headers
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Frontend is served directly by CloudFront + S3
    # Nginx only handles backend and ML service routing
    # This location block is for local testing/fallback only
    location / {
        return 301 https://d3uiapcq065by7.cloudfront.net$request_uri;
    }

    # Backend API
    location /api/ {
        limit_req zone=api_limit burst=20 nodelay;
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ML Service
    location /ml/ {
        limit_req zone=api_limit burst=20 nodelay;
        proxy_pass http://ml_service;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Increase timeout for ML processing
        proxy_read_timeout 300s;
        proxy_connect_timeout 300s;
    }

    # Health check endpoint
    location /health {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }

    # Client max body size for file uploads
    client_max_body_size 10M;
}
```

**Enable Configuration:**
```bash
sudo ln -s /etc/nginx/sites-available/voting-system /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
```

**Test Configuration:**
```bash
sudo nginx -t
# Expected output: syntax is ok, test is successful
```

**Restart Nginx:**
```bash
sudo systemctl restart nginx
```

### 4.7 PM2 Configuration

#### Backend PM2 Configuration

**Create Ecosystem File:**
```bash
cd /var/www/voting-system/backend
nano ecosystem.config.js
```

**Ecosystem Configuration:**
```javascript
module.exports = {
  apps: [
    {
      name: 'voting-backend',
      script: './server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      },
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true
    }
  ]
};
```

**Start Backend with PM2:**
```bash
pm2 start ecosystem.config.js
```

**Verify PM2 Status:**
```bash
pm2 status
# Expected output: voting-backend online

pm2 logs voting-backend
# View backend logs
```

#### ML Service PM2 Configuration

**Start ML Service:**
```bash
cd /var/www/voting-system/ml-service
source venv/bin/activate
pm2 start "gunicorn -c gunicorn.conf.py face_api:app" --name voting-ml
```

**Verify ML Service:**
```bash
pm2 status
# Expected output: voting-backend online, voting-ml online

pm2 logs voting-ml
# View ML service logs
```

#### PM2 Startup Configuration

**Save PM2 Configuration:**
```bash
pm2 save
```

**Generate Startup Script:**
```bash
pm2 startup
```

**Execute Generated Command:**
```bash
# Copy and execute the command shown by pm2 startup
# Example:
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u ubuntu --hp /home/ubuntu
```

**Verify Startup:**
```bash
sudo systemctl status pm2-ubuntu
# Expected output: Active: active (running)
```

### 4.8 Gunicorn Configuration

#### Gunicorn Configuration File

**Navigate to ML Service:**
```bash
cd /var/www/voting-system/ml-service
```

**Create Gunicorn Configuration:**
```bash
nano gunicorn.conf.py
```

**Configuration:**
```python
import multiprocessing

# Server socket
bind = "127.0.0.1:5001"
backlog = 2048

# Worker processes
workers = multiprocessing.cpu_count()  # or 2 for t3.small
worker_class = "sync"
worker_connections = 1000
max_requests = 1000
max_requests_jitter = 50
timeout = 300
keepalive = 2

# Process naming
proc_name = "voting-ml"

# Logging
accesslog = "logs/access.log"
errorlog = "logs/error.log"
loglevel = "info"
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s"'

# Server mechanics
daemon = False
pidfile = "gunicorn.pid"
user = None
group = None
tmp_upload_dir = None

# SSL (if needed)
# keyfile = "/path/to/keyfile"
# certfile = "/path/to/certfile"

# Server hooks
def on_starting(server):
    """Called just before the master process is initialized."""
    pass

def on_reload(server):
    """Called to recycle workers during a reload via SIGHUP."""
    pass

def when_ready(server):
    """Called just after the server is started."""
    pass

def pre_fork(server, worker):
    """Called just before a worker is forked."""
    pass

def post_fork(server, worker):
    """Called just after a worker has been forked."""
    pass

def pre_exec(server):
    """Called just before a new master process is forked."""
    pass

def worker_int(worker):
    """Called just after a worker received the SIGINT signal."""
    pass

def worker_abort(worker):
    """Called when a worker received the SIGABRT signal."""
    pass
```

**Test Gunicorn Configuration:**
```bash
source venv/bin/activate
gunicorn -c gunicorn.conf.py face_api:app
```

**Test Health Endpoint:**
```bash
curl http://localhost:5001/health
# Expected output: {"status": "healthy"}
```

**Stop Test Server:**
```bash
# Press Ctrl+C to stop
```

### 4.9 Firewall Configuration

#### UFW (Uncomplicated Firewall) Setup

**Enable UFW:**
```bash
sudo ufw enable
```

**Default Policies:**
```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
```

**Allow SSH:**
```bash
sudo ufw allow ssh
# Or restrict to specific IP:
sudo ufw allow from YOUR_IP to any port 22
```

**Allow HTTP/HTTPS:**
```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

**Allow Localhost Communication:**
```bash
sudo ufw allow from 127.0.0.1
```

**Check UFW Status:**
```bash
sudo ufw status verbose
```

**Expected Output:**
```
Status: active

To                         Action      From
--                         --          --
22/tcp                     ALLOW       Anywhere
80/tcp                     ALLOW       Anywhere
443/tcp                    ALLOW       Anywhere
127.0.0.1                  ALLOW       Anywhere
```

### 4.10 SSL/TLS Configuration

#### Let's Encrypt SSL Certificate

**Install Certbot:**
```bash
sudo apt install -y certbot python3-certbot-nginx
```

**Obtain SSL Certificate:**
```bash
sudo certbot --nginx -d d3uiapcq065by7.cloudfront.net
```

**Follow Prompts:**
1. Enter email address for renewal notifications
2. Agree to Terms of Service
3. Choose whether to share email with EFF
4. Select domain: d3uiapcq065by7.cloudfront.net
5. Choose redirect option: Option 2 (Redirect HTTP to HTTPS)

**Verify Certificate:**
```bash
sudo certbot certificates
```

**Auto-Renewal:**
```bash
sudo certbot renew --dry-run
```

**Renewal is automatic via systemd timer:**
```bash
sudo systemctl status certbot.timer
```

#### Update Nginx Configuration

**Nginx Configuration is Automatically Updated by Certbot**
- SSL certificate paths added
- SSL protocols configured
- HTTP to HTTPS redirect configured

**Verify Configuration:**
```bash
sudo nginx -t
sudo systemctl reload nginx
```

#### Test SSL Configuration

**Test SSL:**
```bash
curl https://d3uiapcq065by7.cloudfront.net
```

**SSL Labs Test:**
- Visit https://www.ssllabs.com/ssltest/
- Enter domain: d3uiapcq065by7.cloudfront.net
- Check for A+ rating

---

## Section 5: Application Deployment

### 5.1 Actual Deployment Flow

The actual deployment flow for the Secure Campus Voting System follows this sequence:

```
GitHub Repository
        ↓
    EC2 Instance
        ↓
    Backend (PM2)
        ↓
    ML Service (Gunicorn)
        ↓
    CloudFront
        ↓
    S3 (Frontend)
```

**Deployment Steps:**

1. **Code Deployment to EC2**
   - Clone repository from GitHub to EC2 instance
   - Install backend dependencies with `npm install --production`
   - Install ML dependencies with `pip install -r requirements.txt`
   - Configure environment variables for each service

2. **Backend Deployment**
   - Start backend with PM2: `pm2 start ecosystem.config.js`
   - Configure PM2 for auto-restart on boot
   - Verify backend health: `curl http://localhost:5000/api/health`

3. **ML Service Deployment**
   - Create systemd service for ML service
   - Start with Gunicorn: `gunicorn -c gunicorn.conf.py face_api:app`
   - Verify ML service health: `curl http://localhost:5001/health`

4. **Frontend Deployment**
   - Build frontend locally: `cd frontend && npm run build`
   - Upload to S3: `aws s3 sync dist/ s3://your-bucket --delete`
   - Configure CloudFront behaviors:
     - **Default (*)** → S3 origin (React frontend)
     - **/api/*** → Backend origin (EC2 backend)
     - **/ml/*** → Backend origin (EC2 ML service)
   - Invalidate CloudFront cache: `aws cloudfront create-invalidation --distribution-id YOUR_ID --paths "/*"`

**CloudFront Behavior Configuration:**

- **Default Behavior (*)**
  - Origin: S3 bucket
  - Viewer Protocol: Redirect HTTP to HTTPS
  - Allowed Methods: GET, HEAD
  - Cache Policy: CachingOptimized
  - Error Pages: 403/404 → /index.html (SPA routing)

- **/api/* Behavior**
  - Origin: EC2 instance (backend)
  - Viewer Protocol: Redirect HTTP to HTTPS
  - Allowed Methods: GET, POST, PUT, DELETE, OPTIONS
  - Cache Policy: Disabled (no caching for API)
  - Forward Headers: Host, X-Forwarded-For, X-Forwarded-Proto

- **/ml/* Behavior**
  - Origin: EC2 instance (ML service)
  - Viewer Protocol: Redirect HTTP to HTTPS
  - Allowed Methods: GET, POST, OPTIONS
  - Cache Policy: Disabled (no caching for ML)
  - Forward Headers: Host, X-Forwarded-For, X-Forwarded-Proto
  - Timeout: 30 seconds (for ML processing)

**Live URLs:**
- Frontend: https://d3uiapcq065by7.cloudfront.net
- API Health: https://d3uiapcq065by7.cloudfront.net/api/health
- ML Health: https://d3uiapcq065by7.cloudfront.net/ml/health

### 5.2 Backend Deployment

#### Backend Environment Configuration

**Navigate to Backend:**
```bash
cd /var/www/voting-system/backend
```

**Create .env File:**
```bash
cp .env.example .env
nano .env
```

**Production Environment Variables:**
```env
# Server Configuration
PORT=5000
NODE_ENV=production

# Database Configuration
MONGODB_URI=mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority

# Authentication Configuration
JWT_SECRET=<generate-32-byte-hex-secret>
SESSION_SECRET=<generate-32-byte-hex-secret>
JWT_EXPIRE=7d

# Google OAuth Configuration
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback

# Email Configuration
EMAIL_SERVICE=gmail
EMAIL_USER=<your-email@gmail.com>
EMAIL_PASSWORD=<your-app-password>
EMAIL_FROM=<your-email@gmail.com>

# ML Service Configuration
ML_SERVICE_URL=http://localhost:5001

# Frontend URL (for CORS)
FRONTEND_URL=https://d3uiapcq065by7.cloudfront.net

# Security Configuration
BCRYPT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

#### Install Backend Dependencies

**Install Dependencies:**
```bash
npm install --production
```

**Verify Installation:**
```bash
npm list --depth=0
```

#### Start Backend with PM2

**Start Backend:**
```bash
pm2 start server.js --name voting-backend
```

**Or using ecosystem file:**
```bash
pm2 start ecosystem.config.js
```

**Verify Backend Status:**
```bash
pm2 status
pm2 logs voting-backend --lines 50
```

#### Backend Health Check

**Test Health Endpoint:**
```bash
curl http://localhost:5000/api/health
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-07-12T12:00:00.000Z",
  "uptime": 123.456,
  "database": "connected",
  "ml_service": "connected"
}
```

### 5.2 ML Service Deployment

#### ML Service Environment Configuration

**Navigate to ML Service:**
```bash
cd /var/www/voting-system/ml-service
```

**Create .env File:**
```bash
cp .env.example .env
nano .env
```

**Production Environment Variables:**
```env
# Flask Configuration
FLASK_APP=face_api.py
FLASK_ENV=production
SECRET_KEY=<generate-32-byte-hex-secret>

# Server Configuration
HOST=127.0.0.1
PORT=5001

# Face Recognition Configuration
FACE_RECOGNITION_TOLERANCE=0.6
FACE_DETECTION_MODEL=hog
FACE_ENCODINGS_MODEL=large

# Liveness Detection Configuration
LIVENESS_THRESHOLD=0.7
BLINK_THRESHOLD=0.3
HEAD_MOVEMENT_THRESHOLD=0.2

# File Upload Configuration
MAX_FILE_SIZE=10485760
ALLOWED_EXTENSIONS=jpg,jpeg,png

# Logging Configuration
LOG_LEVEL=INFO
LOG_FILE=logs/face_api.log
```

#### Install ML Dependencies

**Activate Virtual Environment:**
```bash
source venv/bin/activate
```

**Install Dependencies:**
```bash
pip install -r requirements.txt
```

**Expected Duration:** 30-45 minutes

#### Start ML Service with Gunicorn

**Start ML Service:**
```bash
gunicorn -c gunicorn.conf.py face_api:app
```

**Or with PM2:**
```bash
pm2 start "gunicorn -c gunicorn.conf.py face_api:app" --name voting-ml
```

**Verify ML Service Status:**
```bash
pm2 status
pm2 logs voting-ml --lines 50
```

#### ML Service Health Check

**Test Health Endpoint:**
```bash
curl http://localhost:5001/health
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-07-12T12:00:00.000Z",
  "model_loaded": true,
  "opencv_version": "4.x.x",
  "face_recognition_version": "1.x.x"
}
```

### 5.3 Frontend Deployment

#### Frontend Environment Configuration

**Navigate to Frontend:**
```bash
cd /var/www/voting-system/frontend
```

**Create .env File:**
```bash
cp .env.example .env
nano .env
```

**Production Environment Variables:**
```env
# API Configuration
# For CloudFront deployment, use relative paths since frontend and API share the same origin
VITE_API_URL=/api
VITE_ML_URL=/ml

# Google OAuth Configuration
VITE_GOOGLE_CLIENT_ID=<your-google-client-id>

# Application Configuration
VITE_APP_NAME=AI-Powered Secure Voting System
VITE_APP_VERSION=1.0.0

# Feature Flags
VITE_ENABLE_FACE_VERIFICATION=true
VITE_ENABLE_LIVENESS_DETECTION=true
```

#### Install Frontend Dependencies

**Install Dependencies:**
```bash
npm install
```

**Fix Terser Issue (if encountered):**
```bash
npm install -D terser
```

#### Build Frontend

**Build for Production:**
```bash
npm run build
```

**Expected Output:**
```
vite v4.x.x
building for production...
✓ 1234 modules transformed.
dist/index.html                   0.45 kB │ gzip:  0.30 kB
dist/assets/index-abc123.js      150.00 kB │ gzip: 45.00 kB
dist/assets/index-def456.css     25.00 kB │ gzip:  8.00 kB
```

**Verify Build:**
```bash
ls -la dist/
# Expected output: index.html, assets folder
```

#### Upload to S3

**Install AWS CLI (if not configured):**
```bash
sudo apt install -y awscli
aws configure
```

**Sync to S3:**
```bash
aws s3 sync dist/ s3://voting-system-frontend --delete
```

**Verify Upload:**
```bash
aws s3 ls s3://voting-system-frontend
```

#### Invalidate CloudFront Cache

**Get Distribution ID:**
```bash
aws cloudfront list-distributions
```

**Create Invalidation:**
```bash
aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
```

**Expected Output:**
```json
{
  "Invalidation": {
    "Id": "I1234567890ABC",
    "Status": "InProgress"
  }
}
```

**Wait for Invalidation:**
```bash
aws cloudfront get-invalidation --distribution-id <DISTRIBUTION_ID> --id I1234567890ABC
```

### 5.4 Environment Configuration

#### Shared Environment Variables

**Create Shared Environment File:**
```bash
cd /var/www/voting-system
nano .env.production
```

**Shared Variables:**
```env
# Application
APP_NAME=AI-Powered Secure Voting System
APP_VERSION=1.0.0
APP_ENV=production

# Domain
DOMAIN=d3uiapcq065by7.cloudfront.net
PROTOCOL=https

# Database
MONGODB_URI=mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority

# Secrets
JWT_SECRET=<generate-secret>
SESSION_SECRET=<generate-secret>
FLASK_SECRET_KEY=<generate-secret>

# Email
EMAIL_SERVICE=gmail
EMAIL_USER=<your-email>
EMAIL_PASSWORD=<your-app-password>

# Google OAuth
GOOGLE_CLIENT_ID=<your-client-id>
GOOGLE_CLIENT_SECRET=<your-client-secret>
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback

# ML Service
ML_SERVICE_URL=http://localhost:5001
ML_SERVICE_PORT=5001

# Backend
BACKEND_URL=http://localhost:5000
BACKEND_PORT=5000

# Frontend
FRONTEND_URL=https://d3uiapcq065by7.cloudfront.net
```

#### Environment Variable Security

**Set File Permissions:**
```bash
chmod 600 /var/www/voting-system/backend/.env
chmod 600 /var/www/voting-system/ml-service/.env
chmod 600 /var/www/voting-system/frontend/.env
chmod 600 /var/www/voting-system/.env.production
```

**Never Commit .env Files:**
```bash
# Verify .gitignore
cat .gitignore | grep .env
# Expected output: .env
```

### 5.5 Database Configuration

#### MongoDB Atlas Connection

**Test Connection:**
```bash
cd /var/www/voting-system/backend
node -e "
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('Connection error:', err));
"
```

#### Database Initialization

**Seed Initial Data (if needed):**
```bash
node scripts/seed.js
```

**Or use MongoDB Compass to manually create initial admin user**

#### Database Indexes

**Ensure Indexes are Created:**
```bash
node scripts/create-indexes.js
```

**Common Indexes:**
- Users: email (unique), role
- Elections: status, startDate, endDate
- Votes: electionId, voterId (unique compound)
- AuditLogs: timestamp, action

### 5.6 Authentication Configuration

#### Google OAuth Setup

**Create Google OAuth 2.0 Credentials:**
1. Navigate to Google Cloud Console
2. Create new project or select existing
3. Enable Google+ API
4. Configure OAuth consent screen
5. Create OAuth 2.0 client ID
6. Add authorized redirect URI: https://d3uiapcq065by7.cloudfront.net/auth/google/callback
7. Copy Client ID and Client Secret

**Update Backend .env:**
```env
GOOGLE_CLIENT_ID=<your-client-id>
GOOGLE_CLIENT_SECRET=<your-client-secret>
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback
```

**Update Frontend .env:**
```env
VITE_GOOGLE_CLIENT_ID=<your-client-id>
```

#### JWT Configuration

**Generate JWT Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Update Backend .env:**
```env
JWT_SECRET=<generated-secret>
JWT_EXPIRE=7d
```

#### Session Configuration

**Generate Session Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Update Backend .env:**
```env
SESSION_SECRET=<generated-secret>
```

### 5.7 Email Service Configuration

#### Gmail App Password Setup

**Enable 2-Factor Authentication:**
1. Go to Google Account settings
2. Enable 2-Factor Authentication
3. Generate App Password for mail

**Generate App Password:**
1. Google Account → Security → App Passwords
2. Select "Mail" and device name
3. Generate password
4. Copy password (16 characters)

**Update Backend .env:**
```env
EMAIL_SERVICE=gmail
EMAIL_USER=<your-email@gmail.com>
EMAIL_PASSWORD=<your-app-password>
EMAIL_FROM=<your-email@gmail.com>
```

#### Test Email Configuration

**Test Email Sending:**
```bash
node scripts/test-email.js
```

**Or use backend API endpoint to send test email**

---

## Section 6: Integration and Testing

### 6.1 Service Integration

#### Verify All Services Running

**Check PM2 Status:**
```bash
pm2 status
```

**Expected Output:**
```
┌─────┬─────────────────┬─────────────┬─────────┬─────────┬──────────┬────────┬──────┬───────────┬──────────┬──────────┐
│ id  │ name            │ version     │ mode    │ pid     │ uptime   │ status │ cpu  │ mem      │ user     │ watching │
├─────┼─────────────────┼─────────────┼─────────┼─────────┼──────────┼────────┼──────┼──────────┼──────────┼──────────┤
│ 0   │ voting-backend  │ 1.0.0       │ fork    │ 12345   │ 2h       │ online │ 0.5% │ 150MB    │ ubuntu   │ disabled │
│ 1   │ voting-ml       │ 1.0.0       │ fork    │ 12346   │ 2h       │ online │ 1.2% │ 300MB    │ ubuntu   │ disabled │
└─────┴─────────────────┴─────────────┴─────────┴─────────┴──────────┴────────┴──────┴──────────┴──────────┴──────────┘
```

**Check Nginx Status:**
```bash
sudo systemctl status nginx
```

**Check System Resources:**
```bash
free -h
df -h
htop
```

#### Test Service Communication

**Test Backend to ML Service:**
```bash
curl http://localhost:5000/api/test-ml-connection
```

**Test Backend to Database:**
```bash
curl http://localhost:5000/api/test-db-connection
```

### 6.2 API Testing

#### Test Health Endpoints

**Backend Health:**
```bash
curl http://localhost:5000/api/health
```

**ML Service Health:**
```bash
curl http://localhost:5001/health
```

**Nginx Health:**
```bash
curl http://localhost/health
```

#### Test Authentication Endpoints

**Test Google OAuth Initiation:**
```bash
curl https://d3uiapcq065by7.cloudfront.net/auth/google
```

**Test Login Endpoint:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

#### Test Election Endpoints

**Test Create Election (requires auth):**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/api/elections \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"title":"Test Election","description":"Test"}'
```

**Test Get Elections:**
```bash
curl https://d3uiapcq065by7.cloudfront.net/api/elections
```

### 6.3 Authentication Testing

#### Test Google OAuth Flow

1. **Navigate to:** https://d3uiapcq065by7.cloudfront.net
2. **Click:** Login with Google
3. **Redirect:** Google OAuth consent screen
4. **Authorize:** Allow permissions
5. **Redirect:** https://d3uiapcq065by7.cloudfront.net/auth/google/callback
6. **Verify:** User is logged in

#### Test JWT Token Validation

**Decode JWT Token:**
```bash
# Get token from browser localStorage or cookies
# Decode using jwt.io or command line
echo "<token>" | cut -d. -f2 | base64 -d
```

**Verify Token Claims:**
- iss (issuer)
- exp (expiration)
- iat (issued at)
- userId (user ID)
- role (user role)

#### Test Session Management

**Test Session Expiration:**
1. Login to application
2. Wait for session to expire (7 days default)
3. Attempt to access protected route
4. Verify redirect to login

### 6.4 Face Recognition Testing

#### Test Face Registration

**Test Face Registration Endpoint:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/ml/register-face \
  -H "Content-Type: multipart/form-data" \
  -F "image=@test-face.jpg" \
  -F "userId=<user-id>"
```

**Expected Response:**
```json
{
  "success": true,
  "faceEncoding": [0.123, 0.456, ...],
  "message": "Face registered successfully"
}
```

#### Test Face Verification

**Test Face Verification Endpoint:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/ml/verify-face \
  -H "Content-Type: multipart/form-data" \
  -F "image=@test-face.jpg" \
  -F "userId=<user-id>"
```

**Expected Response:**
```json
{
  "success": true,
  "verified": true,
  "confidence": 0.95,
  "message": "Face verified successfully"
}
```

#### Test Liveness Detection

**Test Liveness Detection Endpoint:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/ml/check-liveness \
  -H "Content-Type: multipart/form-data" \
  -F "image=@test-face.jpg"
```

**Expected Response:**
```json
{
  "success": true,
  "live": true,
  "confidence": 0.85,
  "message": "Liveness verified"
}
```

### 6.5 End-to-End Testing

#### Test Complete Voting Flow

1. **User Registration:**
   - Navigate to registration page
   - Register with email and password
   - Verify email confirmation

2. **Face Registration:**
   - Login to dashboard
   - Navigate to profile settings
   - Register face using webcam
   - Verify face encoding stored

3. **Election Participation:**
   - Navigate to active election
   - Click "Vote Now"
   - Complete face verification
   - Complete liveness detection
   - Select candidate
   - Confirm vote

4. **Results Viewing:**
   - Navigate to election results
   - Verify vote is counted
   - Verify results are accurate

#### Test Admin Flow

1. **Admin Login:**
   - Login with admin credentials
   - Verify admin dashboard access

2. **Election Creation:**
   - Create new election
   - Add candidates
   - Set election dates
   - Configure voting rules

3. **Election Management:**
   - Start election
   - Monitor voting progress
   - End election
   - Generate results report

### 6.6 Performance Testing

#### Load Testing with Apache Bench

**Install Apache Bench:**
```bash
sudo apt install -y apache2-utils
```

**Test Backend API:**
```bash
ab -n 1000 -c 10 https://d3uiapcq065by7.cloudfront.net/api/health
```

**Test ML Service:**
```bash
ab -n 100 -c 5 http://localhost:5001/health
```

#### Performance Metrics

**Target Metrics:**
- Backend API response time: < 200ms
- ML Service response time: < 2s
- Frontend load time: < 3s
- Concurrent users: 1000+

### 6.7 Security Testing

#### Test Security Headers

**Check Security Headers:**
```bash
curl -I https://d3uiapcq065by7.cloudfront.net
```

**Verify Headers:**
```
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
X-XSS-Protection: 1; mode=block
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

#### Test SSL/TLS Configuration

**SSL Labs Test:**
- Visit https://www.ssllabs.com/ssltest/
- Enter domain: d3uiapcq065by7.cloudfront.net
- Target: A+ rating

#### Test Input Validation

**Test SQL Injection:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"\' OR 1=1 --"}'
```

**Expected Result:** Login fails, no SQL injection

**Test XSS:**
```bash
curl -X POST https://d3uiapcq065by7.cloudfront.net/api/elections \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"title":"<script>alert(1)</script>","description":"test"}'
```

**Expected Result:** Input sanitized, no XSS

---

## Section 7: Troubleshooting Guide

### 7.1 Common Deployment Issues

#### Issue: EC2 Instance Out of Memory

**Symptoms:**
- Services crash frequently
- PM2 shows high memory usage
- System becomes unresponsive

**Diagnosis:**
```bash
free -h
pm2 monit
```

**Solution:**
1. Upgrade instance type (t3.micro → t3.small)
2. Reduce number of PM2 instances
3. Enable PM2 max_memory_restart
4. Add swap space:
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

#### Issue: Port Already in Use

**Symptoms:**
- Service fails to start
- Error: "EADDRINUSE: address already in use"

**Diagnosis:**
```bash
sudo lsof -i :5000
sudo lsof -i :5001
sudo lsof -i :80
sudo lsof -i :443
```

**Solution:**
1. Kill process using port:
```bash
sudo kill -9 <PID>
```
2. Or restart service:
```bash
pm2 restart voting-backend
pm2 restart voting-ml
```

#### Issue: Permission Denied

**Symptoms:**
- Cannot write to directories
- Nginx 500 errors
- PM2 log errors

**Diagnosis:**
```bash
ls -la /var/www/voting-system
```

**Solution:**
```bash
sudo chown -R ubuntu:ubuntu /var/www/voting-system
sudo chmod -R 755 /var/www/voting-system
```

### 7.2 AWS Infrastructure Issues

#### Issue: EC2 Instance Not Accessible

**Symptoms:**
- SSH connection timeout
- "Connection refused" error

**Diagnosis:**
1. Check security group rules
2. Verify instance is running
3. Check key pair permissions

**Solution:**
1. Verify security group allows SSH from your IP
2. Ensure instance state is "running"
3. Check key pair permissions:
```bash
chmod 400 Voting-System.pem
```
4. Use AWS Systems Manager Session Manager as alternative

#### Issue: S3 Access Denied

**Symptoms:**
- Cannot upload files to S3
- 403 Forbidden errors

**Diagnosis:**
```bash
aws s3 ls s3://voting-system-frontend
```

**Solution:**
1. Verify IAM role has S3 permissions
2. Check bucket policy
3. Verify AWS CLI credentials:
```bash
aws configure
```

#### Issue: CloudFront Distribution Not Working

**Symptoms:**
- CloudFront domain returns 403/404
- Distribution stuck in "InProgress" state

**Diagnosis:**
```bash
aws cloudfront get-distribution --id <DISTRIBUTION_ID>
```

**Solution:**
1. Wait for distribution to deploy (15-30 minutes)
2. Verify origin configuration
3. Check bucket policy allows CloudFront access
4. Invalidate cache if needed

### 7.3 Server Configuration Issues

#### Issue: Nginx Configuration Error

**Symptoms:**
- Nginx fails to start
- 502 Bad Gateway errors

**Diagnosis:**
```bash
sudo nginx -t
```

**Solution:**
1. Fix configuration errors reported by nginx -t
2. Check upstream servers are running:
```bash
pm2 status
```
3. Restart Nginx:
```bash
sudo systemctl restart nginx
```

#### Issue: PM2 Services Not Starting

**Symptoms:**
- PM2 shows "errored" status
- Services crash immediately

**Diagnosis:**
```bash
pm2 logs voting-backend --lines 100
pm2 logs voting-ml --lines 100
```

**Solution:**
1. Check error logs for specific error
2. Verify .env file exists and is valid
3. Test service manually:
```bash
node server.js
python face_api.py
```
4. Check port conflicts

#### Issue: Gunicorn Not Starting

**Symptoms:**
- ML service not accessible
- PM2 shows ML service as "errored"

**Diagnosis:**
```bash
pm2 logs voting-ml --lines 100
```

**Solution:**
1. Verify Python virtual environment is activated
2. Check gunicorn.conf.py syntax
3. Test manually:
```bash
source venv/bin/activate
gunicorn -c gunicorn.conf.py face_api:app
```

### 7.4 Application Runtime Issues

#### Issue: Database Connection Failed

**Symptoms:**
- Backend logs show MongoDB connection errors
- API endpoints return 500 errors

**Diagnosis:**
```bash
pm2 logs voting-backend --lines 50
```

**Solution:**
1. Verify MongoDB URI in .env
2. Check MongoDB Atlas cluster is running
3. Verify IP whitelist includes EC2 IP
4. Test connection manually:
```bash
node -e "const mongoose = require('mongoose'); mongoose.connect(process.env.MONGODB_URI).then(() => console.log('Connected')).catch(err => console.error(err));"
```

#### Issue: JWT Token Invalid

**Symptoms:**
- Authentication fails
- "Invalid token" errors

**Diagnosis:**
1. Check JWT_SECRET matches between .env files
2. Verify token is not expired
3. Check token format

**Solution:**
1. Regenerate JWT_SECRET
2. Update all .env files
3. Restart services:
```bash
pm2 restart all
```

#### Issue: Google OAuth Fails

**Symptoms:**
- OAuth redirect fails
- "redirect_uri_mismatch" error

**Diagnosis:**
1. Check Google OAuth console settings
2. Verify callback URL matches

**Solution:**
1. Update Google OAuth console with correct callback URL:
```
https://d3uiapcq065by7.cloudfront.net/auth/google/callback
```
2. Update backend .env:
```env
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback
```
3. Restart backend

### 7.5 Database Connectivity Issues

#### Issue: MongoDB Atlas IP Whitelist

**Symptoms:**
- Connection refused from MongoDB Atlas
- Timeout errors

**Diagnosis:**
1. Check MongoDB Atlas Network Access
2. Verify EC2 public IP is whitelisted

**Solution:**
1. Add EC2 public IP to MongoDB Atlas whitelist
2. Or use 0.0.0.0/0 for testing (not recommended for production)
3. Consider VPC peering for production

#### Issue: Database Query Slow

**Symptoms:**
- API endpoints slow
- Database queries timeout

**Diagnosis:**
1. MongoDB Atlas performance metrics
2. Enable query logging

**Solution:**
1. Create appropriate indexes
2. Optimize queries
3. Upgrade MongoDB Atlas tier if needed

### 7.6 ML Service Issues

#### Issue: dlib Installation Fails

**Symptoms:**
- pip install dlib fails
- Compilation errors

**Diagnosis:**
```bash
pip install dlib
```

**Solution:**
1. Ensure sufficient RAM (t3.small minimum)
2. Install build dependencies:
```bash
sudo apt install -y build-essential cmake
```
3. Wait patiently for compilation (20-30 minutes)
4. Monitor with htop

#### Issue: face_recognition Import Error

**Symptoms:**
- ImportError: No module named 'face_recognition'
- ModuleNotFoundError

**Diagnosis:**
```bash
python -c "import face_recognition"
```

**Solution:**
1. Activate virtual environment:
```bash
source venv/bin/activate
```
2. Install face_recognition:
```bash
pip install face_recognition
```
3. Install system dependencies:
```bash
sudo apt install -y libgl1 libglib2.0-0 libsm6 libxext6 libxrender1 libgomp1
```

#### Issue: OpenCV Import Error

**Symptoms:**
- ImportError: libGL.so.1
- OpenCV fails to load

**Solution:**
```bash
sudo apt install -y libgl1 libglib2.0-0 libsm6 libxext6 libxrender1 libgomp1
```

#### Issue: ML Service Slow Response

**Symptoms:**
- Face verification takes > 5 seconds
- API timeouts

**Diagnosis:**
```bash
pm2 monit
```

**Solution:**
1. Increase Gunicorn timeout
2. Optimize face recognition model
3. Upgrade EC2 instance type
4. Implement caching for face encodings

### 7.7 Network and DNS Issues

#### Issue: DuckDNS Not Updating

**Symptoms:**
- Domain doesn't resolve to correct IP
- DNS propagation delay

**Diagnosis:**
```bash
ping d3uiapcq065by7.cloudfront.net
nslookup d3uiapcq065by7.cloudfront.net
```

**Solution:**
1. Manually update DuckDNS IP
2. Wait for DNS propagation (up to 24 hours)
3. Configure dynamic DNS update script

#### Issue: SSL Certificate Not Working

**Symptoms:**
- Browser shows SSL warning
- Certificate expired

**Diagnosis:**
```bash
sudo certbot certificates
```

**Solution:**
1. Renew certificate:
```bash
sudo certbot renew
```
2. Check Nginx SSL configuration
3. Restart Nginx:
```bash
sudo systemctl restart nginx
```

### 7.8 Performance Issues

#### Issue: High CPU Usage

**Symptoms:**
- CPU usage consistently > 80%
- System slow to respond

**Diagnosis:**
```bash
htop
pm2 monit
```

**Solution:**
1. Identify process using high CPU
2. Optimize code or queries
3. Scale horizontally (add more instances)
4. Upgrade instance type

#### Issue: High Memory Usage

**Symptoms:**
- Memory usage > 90%
- OOM (Out of Memory) errors

**Diagnosis:**
```bash
free -h
pm2 monit
```

**Solution:**
1. Add swap space
2. Enable PM2 max_memory_restart
3. Reduce number of workers
4. Upgrade instance type

#### Issue: Slow API Response

**Symptoms:**
- API response time > 2 seconds
- User experience degraded

**Diagnosis:**
```bash
curl -w "@curl-format.txt" -o /dev/null -s https://d3uiapcq065by7.cloudfront.net/api/health
```

**Solution:**
1. Enable database query optimization
2. Implement caching
3. Use CloudFront CDN
4. Optimize Nginx configuration

---

## Section 8: Maintenance Procedures

### 8.1 Routine Maintenance Tasks

#### Daily Tasks

**Check Service Status:**
```bash
pm2 status
sudo systemctl status nginx
```

**Review Logs:**
```bash
pm2 logs voting-backend --lines 100
pm2 logs voting-ml --lines 100
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

**Monitor System Resources:**
```bash
free -h
df -h
htop
```

#### Weekly Tasks

**Review Security Updates:**
```bash
sudo apt update
sudo apt list --upgradable
```

**Review Error Logs:**
```bash
grep ERROR /var/www/voting-system/backend/logs/error.log
grep ERROR /var/www/voting-system/ml-service/logs/error.log
```

**Check SSL Certificate Expiry:**
```bash
sudo certbot certificates
```

#### Monthly Tasks

**Apply Security Updates:**
```bash
sudo apt upgrade -y
sudo apt autoremove -y
```

**Review AWS Costs:**
- Check AWS Billing Console
- Review cost optimization opportunities

**Database Maintenance:**
- Review MongoDB Atlas metrics
- Check index usage
- Archive old data if needed

### 8.2 Log Management

#### Log Rotation Configuration

**Backend Log Rotation:**
```bash
sudo nano /etc/logrotate.d/voting-backend
```

**Configuration:**
```
/var/www/voting-system/backend/logs/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 ubuntu ubuntu
    sharedscripts
    postrotate
        pm2 reload voting-backend
    endscript
}
```

**ML Service Log Rotation:**
```bash
sudo nano /etc/logrotate.d/voting-ml
```

**Configuration:**
```
/var/www/voting-system/ml-service/logs/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 ubuntu ubuntu
    sharedscripts
    postrotate
        pm2 reload voting-ml
    endscript
}
```

**Nginx Log Rotation:**
```bash
sudo nano /etc/logrotate.d/nginx
```

**Test Log Rotation:**
```bash
sudo logrotate -f /etc/logrotate.d/voting-backend
```

#### Log Analysis

**View Recent Errors:**
```bash
grep "$(date +%Y-%m-%d)" /var/www/voting-system/backend/logs/error.log | grep ERROR
```

**Count Error Types:**
```bash
grep ERROR /var/www/voting-system/backend/logs/error.log | awk '{print $5}' | sort | uniq -c
```

**Monitor API Response Times:**
```bash
grep "response_time" /var/log/nginx/access.log | awk '{print $NF}' | sort -n
```

### 8.3 Backup Procedures

#### Database Backup

**MongoDB Atlas Automated Backups:**
- Enabled by default on paid tiers
- Configure retention policy in Atlas console
- Test restoration procedure

**Manual Backup:**
```bash
mongodump --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" --out=/backup/mongodb/$(date +%Y-%m-%d)
```

**Compress Backup:**
```bash
tar -czf /backup/mongodb-backup-$(date +%Y-%m-%d).tar.gz /backup/mongodb/$(date +%Y-%m-%d)
```

#### File System Backup

**Backup Application Files:**
```bash
tar -czf /backup/voting-system-$(date +%Y-%m-%d).tar.gz /var/www/voting-system
```

**Backup Configuration Files:**
```bash
tar -czf /backup/config-$(date +%Y-%m-%d).tar.gz /etc/nginx /etc/letsencrypt
```

#### Upload Backups to S3

**Create S3 Bucket for Backups:**
```bash
aws s3 mb s3://voting-system-backups
```

**Upload Backups:**
```bash
aws s3 cp /backup/mongodb-backup-$(date +%Y-%m-%d).tar.gz s3://voting-system-backups/
aws s3 cp /backup/voting-system-$(date +%Y-%m-%d).tar.gz s3://voting-system-backups/
```

**Configure S3 Lifecycle:**
- Set up lifecycle rules to delete old backups
- Transition to Glacier for long-term storage

### 8.4 Update Procedures

#### Backend Update

**Pull Latest Code:**
```bash
cd /var/www/voting-system
git pull origin main
```

**Install Dependencies:**
```bash
cd backend
npm install
```

**Restart Backend:**
```bash
pm2 restart voting-backend
```

**Verify Update:**
```bash
pm2 logs voting-backend --lines 50
curl http://localhost:5000/api/health
```

#### ML Service Update

**Pull Latest Code:**
```bash
cd /var/www/voting-system
git pull origin main
```

**Update Dependencies:**
```bash
cd ml-service
source venv/bin/activate
pip install -r requirements.txt
```

**Restart ML Service:**
```bash
pm2 restart voting-ml
```

**Verify Update:**
```bash
pm2 logs voting-ml --lines 50
curl http://localhost:5001/health
```

#### Frontend Update

**Pull Latest Code:**
```bash
cd /var/www/voting-system
git pull origin main
```

**Build Frontend:**
```bash
cd frontend
npm install
npm run build
```

**Upload to S3:**
```bash
aws s3 sync dist/ s3://voting-system-frontend --delete
```

**Invalidate CloudFront Cache:**
```bash
aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
```

### 8.5 Scaling Procedures

#### Horizontal Scaling

**Launch Additional EC2 Instance:**
1. Clone existing EC2 instance
2. Configure same security groups
3. Deploy application
4. Configure load balancer

**Configure Load Balancer:**
1. Create Application Load Balancer
2. Register EC2 instances
3. Configure health checks
4. Update DNS to point to ALB

#### Vertical Scaling

**Upgrade Instance Type:**
1. Stop EC2 instance
2. Change instance type (t3.small → t3.medium)
3. Start instance
4. Verify services running

**Resize EBS Volume:**
1. Stop instance
2. Modify volume size
3. Start instance
4. Extend filesystem:
```bash
sudo growpart /dev/xvda 1
sudo resize2fs /dev/xvda1
```

#### Database Scaling

**Upgrade MongoDB Atlas Tier:**
1. Navigate to Atlas console
2. Select cluster
3. Modify cluster tier
4. Schedule maintenance window

**Add Database Indexes:**
```bash
node scripts/create-indexes.js
```

### 8.6 Monitoring Procedures

#### Health Monitoring

**Automated Health Checks:**
```bash
# Add to crontab
*/5 * * * * curl -f http://localhost:5000/api/health || echo "Backend down" | mail -s "Backend Alert" admin@example.com
*/5 * * * * curl -f http://localhost:5001/health || echo "ML service down" | mail -s "ML Service Alert" admin@example.com
```

#### Performance Monitoring

**Monitor PM2 Metrics:**
```bash
pm2 monit
```

**Monitor Nginx Metrics:**
```bash
sudo tail -f /var/log/nginx/access.log
```

#### Resource Monitoring

**Set Up CloudWatch:**
1. Install CloudWatch agent
2. Configure metrics collection
3. Set up dashboards
4. Configure alarms

**CloudWatch Agent Configuration:**
```json
{
  "metrics": {
    "metrics_collected": {
      "mem": {
        "measurement": ["mem_used_percent"]
      },
      "cpu": {
        "measurement": ["cpu_usage_active"]
      }
    }
  }
}
```

---

## Section 9: Security Best Practices

### 9.1 Infrastructure Security

#### EC2 Security

**Security Group Best Practices:**
- Restrict SSH access to specific IP addresses
- Use AWS Systems Manager Session Manager instead of SSH
- Regularly review and update security group rules
- Remove unnecessary rules

**IAM Best Practices:**
- Use IAM roles instead of access keys on EC2
- Follow principle of least privilege
- Rotate credentials regularly
- Enable MFA for all IAM users
- Use AWS Secrets Manager for sensitive data

**Instance Security:**
- Enable termination protection
- Use encrypted EBS volumes
- Regularly patch and update
- Disable password-based authentication
- Use key-based authentication only

#### S3 Security

**Bucket Security:**
- Enable bucket versioning
- Enable server-side encryption
- Use bucket policies to restrict access
- Enable CloudTrail logging
- Regularly review bucket permissions

**Object Security:**
- Use presigned URLs for temporary access
- Enable object-level encryption
- Set appropriate object ACLs
- Use lifecycle policies for data retention

#### CloudFront Security

**Distribution Security:**
- Enable HTTPS only
- Use AWS WAF for additional protection
- Configure geo-restriction if needed
- Enable field-level encryption for sensitive data
- Use signed URLs or signed cookies for access control

### 9.2 Application Security

#### Backend Security

**Input Validation:**
- Validate all user inputs
- Sanitize data to prevent XSS
- Use parameterized queries to prevent SQL injection
- Implement rate limiting
- Use CORS properly

**Authentication Security:**
- Use strong JWT secrets
- Implement token expiration
- Use secure cookie flags
- Implement refresh token rotation
- Enable multi-factor authentication

**API Security:**
- Implement rate limiting
- Use API keys for external access
- Validate all requests
- Implement proper error handling
- Don't expose sensitive information in errors

#### Frontend Security

**Content Security Policy:**
- Implement CSP headers
- Use HTTPS only
- Validate all user inputs
- Sanitize HTML output
- Use subresource integrity

**Data Security:**
- Don't store sensitive data in localStorage
- Use secure cookies for authentication
- Implement proper logout
- Clear sensitive data on logout
- Use secure communication protocols

### 9.3 Data Security

#### Encryption at Rest

**Database Encryption:**
- Enable MongoDB Atlas encryption at rest
- Use encrypted connections
- Encrypt sensitive fields
- Use application-level encryption for PII

**File Encryption:**
- Encrypt EBS volumes
- Use encrypted S3 buckets
- Encrypt backups
- Use KMS for key management

#### Encryption in Transit

**SSL/TLS Configuration:**
- Use TLS 1.2 or higher
- Use strong cipher suites
- Enable HSTS
- Use valid SSL certificates
- Regularly renew certificates

**API Security:**
- Use HTTPS for all API calls
- Validate SSL certificates
- Implement certificate pinning (mobile)
- Use secure communication protocols

### 9.4 Network Security

#### Firewall Configuration

**UFW Configuration:**
- Default deny incoming
- Default allow outgoing
- Only allow necessary ports
- Restrict SSH access
- Regularly review rules

**VPC Configuration:**
- Use private subnets for application servers
- Use public subnets only for load balancers
- Use security groups to control traffic
- Implement network ACLs
- Use VPC peering for secure communication

#### DDoS Protection

**AWS Shield:**
- Enable AWS Shield Standard
- Consider AWS Shield Advanced for critical applications
- Configure rate-based rules
- Implement geo-blocking if needed
- Use CloudFront for DDoS protection

### 9.5 Access Control

#### Role-Based Access Control

**User Roles:**
- Admin: Full system access
- Election Commissioner: Election management
- Voter: Voting only
- Auditor: Read-only access

**Implementation:**
- Implement RBAC in backend
- Use middleware to enforce role-based access
- Regularly review user permissions
- Implement principle of least privilege

#### Authentication

**Multi-Factor Authentication:**
- Enable MFA for admin accounts
- Use TOTP or hardware tokens
- Implement backup codes
- Regularly review MFA settings

**Session Management:**
- Implement session timeout
- Use secure session storage
- Implement session invalidation on logout
- Monitor for suspicious sessions

### 9.6 Compliance Requirements

#### Data Protection

**GDPR Compliance:**
- Implement data minimization
- Provide data export functionality
- Implement right to be forgotten
- Obtain explicit consent
- Maintain data processing records

**Audit Logging:**
- Log all administrative actions
- Log all voting operations
- Maintain immutable audit logs
- Regularly review logs
- Implement log tamper detection

#### Security Audits

**Regular Security Audits:**
- Conduct penetration testing
- Review access logs
- Scan for vulnerabilities
- Review security configurations
- Update security policies

**Incident Response:**
- Implement incident response plan
- Define escalation procedures
- Conduct regular drills
- Maintain contact information
- Document incidents

---

## Section 10: Monitoring and Alerting

### 10.1 Health Monitoring

#### Application Health Checks

**Backend Health Check:**
```bash
curl http://localhost:5000/api/health
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-07-12T12:00:00.000Z",
  "uptime": 123.456,
  "database": "connected",
  "ml_service": "connected"
}
```

**ML Service Health Check:**
```bash
curl http://localhost:5001/health
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-07-12T12:00:00.000Z",
  "model_loaded": true,
  "opencv_version": "4.x.x"
}
```

**Automated Health Monitoring:**
```bash
# Add to crontab
*/5 * * * * /home/ubuntu/scripts/health-check.sh
```

### 10.2 Performance Monitoring

#### Response Time Monitoring

**Monitor API Response Times:**
```bash
curl -w "@curl-format.txt" -o /dev/null -s https://d3uiapcq065by7.cloudfront.net/api/health
```

**curl-format.txt:**
```
time_namelookup:  %{time_namelookup}\n
time_connect:     %{time_connect}\n
time_appconnect:  %{time_appconnect}\n
time_pretransfer: %{time_pretransfer}\n
time_starttransfer: %{time_starttransfer}\n
time_total:       %{time_total}\n
```

**Target Metrics:**
- Backend API: < 200ms
- ML Service: < 2s
- Frontend load: < 3s

#### Resource Monitoring

**CPU Monitoring:**
```bash
top -bn1 | grep "Cpu(s)" | sed "s/.*, *\([0-9.]*\)%* id.*/\1/" | awk '{print 100 - $1"%"}'
```

**Memory Monitoring:**
```bash
free -m | awk 'NR==2{printf "%.2f%%\n", $3*100/$2 }'
```

**Disk Monitoring:**
```bash
df -h | awk '$NF=="/"{printf "%s\n", $5}'
```

### 10.3 Error Monitoring

#### Log Monitoring

**Monitor Error Logs:**
```bash
tail -f /var/www/voting-system/backend/logs/error.log | grep ERROR
tail -f /var/www/voting-system/ml-service/logs/error.log | grep ERROR
tail -f /var/log/nginx/error.log
```

**Error Counting:**
```bash
grep ERROR /var/www/voting-system/backend/logs/error.log | wc -l
```

#### Error Alerting

**Email Alerts for Errors:**
```bash
# Add to crontab
*/10 * * * * grep ERROR /var/www/voting-system/backend/logs/error.log | tail -10 | mail -s "Backend Errors" admin@example.com
```

**Slack Integration:**
```bash
# Use webhook to send errors to Slack
curl -X POST -H 'Content-type: application/json' --data '{"text":"Backend Error"}' https://hooks.slack.com/services/YOUR/WEBHOOK/URL
```

### 10.4 Security Monitoring

#### Access Monitoring

**Monitor Failed Login Attempts:**
```bash
grep "Failed login" /var/www/voting-system/backend/logs/error.log
```

**Monitor Suspicious Activity:**
```bash
grep "suspicious" /var/www/voting-system/backend/logs/error.log
```

#### Security Alerting

**AWS CloudTrail:**
- Enable CloudTrail logging
- Monitor for unusual API activity
- Set up CloudTrail alerts
- Review logs regularly

**AWS GuardDuty:**
- Enable GuardDuty for threat detection
- Configure findings export
- Set up automated responses
- Regularly review findings

### 10.5 Resource Monitoring

#### CloudWatch Metrics

**Enable CloudWatch Monitoring:**
1. Install CloudWatch agent
2. Configure metrics collection
3. Set up custom metrics
4. Create dashboards

**Key Metrics to Monitor:**
- CPU utilization
- Memory utilization
- Disk usage
- Network in/out
- API response times
- Error rates

#### CloudWatch Alarms

**Create Alarms:**
1. CPU > 80% for 5 minutes
2. Memory > 90% for 5 minutes
3. Disk usage > 80%
4. API error rate > 5%
5. Response time > 2s

**Alarm Actions:**
- Send SNS notifications
- Auto-scale instances
- Send to Slack
- Create incident ticket

### 10.6 Alert Configuration

#### SNS Configuration

**Create SNS Topic:**
```bash
aws sns create-topic --name voting-system-alerts
```

**Subscribe to Topic:**
```bash
aws sns subscribe --topic-arn arn:aws:sns:region:account-id:voting-system-alerts --protocol email --notification-endpoint admin@example.com
```

#### CloudWatch Alarms with SNS

**Create Alarm:**
```bash
aws cloudwatch put-metric-alarm --alarm-name HighCPU --alarm-description "Alert when CPU > 80%" --metric-name CPUUtilization --namespace AWS/EC2 --statistic Average --period 300 --threshold 80 --comparison-operator GreaterThanThreshold --dimensions Name=InstanceId,Value=i-1234567890abcdef0 --evaluation-periods 2 --alarm-actions arn:aws:sns:region:account-id:voting-system-alerts
```

#### Slack Integration

**Create Lambda Function:**
```python
import json
import urllib3

http = urllib3.PoolManager()

def lambda_handler(event, context):
    message = event['Records'][0]['Sns']['Message']
    slack_webhook_url = 'https://hooks.slack.com/services/YOUR/WEBHOOK/URL'
    
    payload = {
        'text': message
    }
    
    response = http.request(
        'POST',
        slack_webhook_url,
        body=json.dumps(payload),
        headers={'Content-Type': 'application/json'}
    )
    
    return {
        'statusCode': response.status,
        'body': json.dumps('Message sent to Slack')
    }
```

---

## Section 11: Backup and Recovery

### 11.1 Backup Strategy

#### Backup Types

**Full Backup:**
- Complete system backup
- Performed weekly
- Includes all data and configuration

**Incremental Backup:**
- Only changes since last backup
- Performed daily
- Faster and uses less storage

**Differential Backup:**
- Changes since last full backup
- Performed daily
- Faster restoration than incremental

#### Backup Schedule

**Daily:**
- MongoDB incremental backup
- Application logs
- Configuration files

**Weekly:**
- Full MongoDB backup
- Application files
- System configuration

**Monthly:**
- Archive old backups
- Long-term retention
- Offsite backup

### 11.2 Automated Backup Procedures

#### MongoDB Atlas Automated Backups

**Enable Continuous Backups:**
1. Navigate to MongoDB Atlas console
2. Select cluster
3. Configure backup settings
4. Enable continuous backups
5. Set retention period (7-90 days)

**Snapshot Schedule:**
1. Configure snapshot schedule
2. Set retention policy
3. Choose time window (low traffic)
4. Enable point-in-time recovery

#### Application Backup Script

**Create Backup Script:**
```bash
nano /home/ubuntu/scripts/backup.sh
```

**Script Content:**
```bash
#!/bin/bash

# Configuration
BACKUP_DIR="/backup"
DATE=$(date +%Y-%m-%d)
S3_BUCKET="s3://voting-system-backups"

# Create backup directory
mkdir -p $BACKUP_DIR/$DATE

# MongoDB backup
mongodump --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" --out=$BACKUP_DIR/$DATE/mongodb

# Application files backup
tar -czf $BACKUP_DIR/$DATE/voting-system.tar.gz /var/www/voting-system

# Configuration backup
tar -czf $BACKUP_DIR/$DATE/config.tar.gz /etc/nginx /etc/letsencrypt

# Upload to S3
aws s3 sync $BACKUP_DIR/$DATE $S3_BUCKET/$DATE

# Clean old backups (keep 30 days)
find $BACKUP_DIR -type d -mtime +30 -exec rm -rf {} \;

echo "Backup completed: $DATE"
```

**Make Script Executable:**
```bash
chmod +x /home/ubuntu/scripts/backup.sh
```

**Add to Crontab:**
```bash
# Daily backup at 2 AM
0 2 * * * /home/ubuntu/scripts/backup.sh
```

### 11.3 Manual Backup Procedures

#### Manual MongoDB Backup

**On-Demand Backup:**
```bash
mongodump --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" --out=/backup/manual-$(date +%Y-%m-%d-%H%M)
```

**Compress Backup:**
```bash
tar -czf /backup/manual-mongodb-$(date +%Y-%m-%d-%H%M).tar.gz /backup/manual-$(date +%Y-%m-%d-%H%M)
```

#### Manual Application Backup

**Backup Application Files:**
```bash
tar -czf /backup/manual-app-$(date +%Y-%m-%d-%H%M).tar.gz /var/www/voting-system
```

**Backup Configuration:**
```bash
tar -czf /backup/manual-config-$(date +%Y-%m-%d-%H%M).tar.gz /etc/nginx /etc/letsencrypt
```

### 11.4 Recovery Procedures

#### MongoDB Recovery

**Restore from Backup:**
```bash
mongorestore --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" /backup/2026-07-12/mongodb
```

**Restore Specific Collection:**
```bash
mongorestore --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" --db voting-system /backup/2026-07-12/mongodb/voting-system/users.bson
```

#### Application Recovery

**Restore Application Files:**
```bash
tar -xzf /backup/2026-07-12/voting-system.tar.gz -C /
```

**Restore Configuration:**
```bash
tar -xzf /backup/2026-07-12/config.tar.gz -C /
```

**Restart Services:**
```bash
pm2 restart all
sudo systemctl restart nginx
```

### 11.5 Disaster Recovery

#### Disaster Recovery Plan

**Recovery Time Objective (RTO):** 4 hours
**Recovery Point Objective (RPO):** 1 hour

**Recovery Steps:**
1. Assess damage and scope
2. Declare disaster
3. Activate recovery team
4. Restore from latest backup
5. Verify data integrity
6. Test application functionality
7. Switch DNS to recovered system
8. Monitor for issues
9. Document incident
10. Conduct post-incident review

#### Multi-Region Disaster Recovery

**Set Up DR Region:**
1. Create infrastructure in secondary region
2. Replicate data to secondary region
3. Configure DNS failover
4. Regularly test failover
5. Document procedures

**Failover Procedure:**
1. Update DNS to point to DR region
2. Verify services are running
3. Monitor performance
4. Switch back when primary is recovered

### 11.6 Backup Verification

#### Regular Backup Testing

**Test MongoDB Restore:**
```bash
# Restore to test database
mongorestore --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" --db voting-system-test /backup/2026-07-12/mongodb
```

**Test Application Restore:**
```bash
# Restore to test environment
tar -xzf /backup/2026-07-12/voting-system.tar.gz -C /var/www/test
```

#### Backup Integrity Check

**Verify Backup Files:**
```bash
# Check tar.gz integrity
tar -tzf /backup/2026-07-12/voting-system.tar.gz

# Check MongoDB backup
ls -la /backup/2026-07-12/mongodb
```

**Verify S3 Uploads:**
```bash
aws s3 ls s3://voting-system-backups/2026-07-12/
```

---

## Section 12: Performance Optimization

### 12.1 Application Optimization

#### Backend Optimization

**Enable Compression:**
```javascript
// In Express app
app.use(compression());
```

**Implement Caching:**
```javascript
const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 600 }); // 10 minutes

app.get('/api/elections', (req, res) => {
  const cached = cache.get('elections');
  if (cached) return res.json(cached);
  
  // Fetch from database
  const elections = await Election.find();
  cache.set('elections', elections);
  res.json(elections);
});
```

**Optimize Database Queries:**
```javascript
// Use select to limit fields
const users = await User.find().select('name email role');

// Use lean for faster queries
const elections = await Election.find().lean();

// Use pagination
const elections = await Election.find().skip(10).limit(10);
```

#### Frontend Optimization

**Code Splitting:**
```javascript
// React.lazy for code splitting
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
```

**Image Optimization:**
- Use WebP format
- Implement lazy loading
- Use responsive images
- Compress images

**Bundle Optimization:**
```javascript
// vite.config.js
export default {
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          ui: ['lucide-react']
        }
      }
    }
  }
}
```

### 12.2 Database Optimization

#### Index Optimization

**Create Indexes:**
```javascript
// Compound index for votes
db.votes.createIndex({ electionId: 1, voterId: 1 }, { unique: true });

// Index for elections
db.elections.createIndex({ status: 1, startDate: 1 });

// Index for users
db.users.createIndex({ email: 1 }, { unique: true });
```

**Index Usage Analysis:**
```javascript
db.users.getIndexes()
db.users.find({ email: 'test@example.com' }).explain('executionStats')
```

#### Query Optimization

**Use Projection:**
```javascript
// Only select needed fields
const users = await User.find({}, { name: 1, email: 1, _id: 0 });
```

**Use Aggregation Pipeline:**
```javascript
// Efficient aggregation
const results = await Election.aggregate([
  { $match: { status: 'active' } },
  { $lookup: { from: 'votes', localField: '_id', foreignField: 'electionId', as: 'votes' } },
  { $addFields: { voteCount: { $size: '$votes' } } }
]);
```

### 12.3 Network Optimization

#### CDN Optimization

**CloudFront Configuration:**
- Enable compression
- Configure cache behavior
- Use edge locations
- Implement cache invalidation strategy

**Cache Headers:**
```nginx
# In Nginx
location /static/ {
  expires 1y;
  add_header Cache-Control "public, immutable";
}
```

#### HTTP/2

**Enable HTTP/2:**
```nginx
# In Nginx
listen 443 ssl http2;
```

### 12.4 Caching Strategy

#### Application-Level Caching

**Redis Caching:**
```javascript
const redis = require('redis');
const client = redis.createClient();

app.get('/api/elections/:id', async (req, res) => {
  const cached = await client.get(`election:${req.params.id}`);
  if (cached) return res.json(JSON.parse(cached));
  
  const election = await Election.findById(req.params.id);
  await client.setex(`election:${req.params.id}`, 3600, JSON.stringify(election));
  res.json(election);
});
```

#### Database Caching

**MongoDB Caching:**
- Enable WiredTiger cache
- Configure appropriate cache size
- Use in-memory storage for hot data

### 12.5 Load Balancing

#### Application Load Balancer

**Create ALB:**
1. Navigate to EC2 → Load Balancers
2. Create Application Load Balancer
3. Configure target groups
4. Register EC2 instances
5. Configure health checks

**Health Check Configuration:**
- Protocol: HTTP
- Path: /api/health
- Interval: 30 seconds
- Timeout: 5 seconds
- Healthy threshold: 2
- Unhealthy threshold: 2

#### Nginx Load Balancing

**Configure Upstream:**
```nginx
upstream backend {
    least_conn;
    server localhost:5000;
    server localhost:5001 backup;
}
```

### 12.6 CDN Optimization

#### CloudFront Optimization

**Cache Behavior:**
- Static assets: Cache for 1 year
- API responses: No caching
- HTML: Cache for 1 hour

**Compression:**
- Enable Gzip compression
- Compress text-based files
- Configure file types

**Edge Caching:**
- Use edge locations for static content
- Configure TTL appropriately
- Implement cache invalidation

---

## Section 13: Scaling Strategy

### 13.1 Horizontal Scaling

#### Multiple EC2 Instances

**Launch Additional Instances:**
1. Clone existing EC2 instance
2. Configure same security groups
3. Deploy application
4. Configure load balancer

**Load Balancer Configuration:**
1. Create Application Load Balancer
2. Configure target groups
3. Register instances
4. Configure health checks
5. Update DNS

#### Auto Scaling

**Create Auto Scaling Group:**
1. Create launch template
2. Configure scaling policies
3. Set up alarms
4. Test scaling

**Scaling Policies:**
- Scale out when CPU > 70%
- Scale in when CPU < 30%
- Minimum instances: 2
- Maximum instances: 10

### 13.2 Vertical Scaling

#### Instance Type Upgrade

**Upgrade Procedure:**
1. Stop EC2 instance
2. Change instance type
3. Start instance
4. Verify services

**Instance Types:**
- t3.small: 2 vCPU, 2 GB RAM
- t3.medium: 2 vCPU, 4 GB RAM
- t3.large: 2 vCPU, 8 GB RAM
- m5.large: 2 vCPU, 8 GB RAM (better for sustained performance)

#### EBS Volume Resize

**Resize Procedure:**
1. Stop instance
2. Modify volume size
3. Start instance
4. Extend filesystem:
```bash
sudo growpart /dev/xvda 1
sudo resize2fs /dev/xvda1
```

### 13.3 Auto-scaling Configuration

#### CloudWatch Auto Scaling

**Create Scaling Policy:**
```bash
aws autoscaling put-scaling-policy --auto-scaling-group-name voting-system-asg --policy-name scale-up --scaling-adjustment 1 --adjustment-type ChangeInCapacity
```

**Configure Alarms:**
```bash
aws cloudwatch put-metric-alarm --alarm-name HighCPU --metric-name CPUUtilization --namespace AWS/EC2 --statistic Average --period 300 --threshold 70 --comparison-operator GreaterThanThreshold
```

### 13.4 Database Scaling

#### MongoDB Atlas Scaling

**Upgrade Cluster Tier:**
1. Navigate to Atlas console
2. Select cluster
3. Modify cluster tier
4. Schedule maintenance

**Cluster Tiers:**
- M0: Shared RAM, 512 MB storage (free)
- M2: Shared RAM, 2 GB storage
- M5: Dedicated, 4 GB RAM, 20 GB storage
- M10: Dedicated, 2 GB RAM, 32 GB storage

#### Read Replicas

**Add Read Replicas:**
1. Navigate to Atlas console
2. Configure replication
3. Add replica nodes
4. Update connection string

### 13.5 ML Service Scaling

#### ML Service Scaling

**Multiple Gunicorn Workers:**
```python
# gunicorn.conf.py
workers = multiprocessing.cpu_count() * 2 + 1
```

**ML Service Load Balancing:**
```nginx
upstream ml_service {
    least_conn;
    server localhost:5001;
    server localhost:5002;
    server localhost:5003;
}
```

#### GPU Instances

**Use GPU Instances for ML:**
1. Use p3 or g4 instances
2. Install CUDA drivers
3. Optimize ML models for GPU
4. Configure auto-scaling for GPU instances

---

## Section 14: Operational Procedures

### 14.1 Deployment Procedures

#### Standard Deployment

**Pre-Deployment Checklist:**
- [ ] Backup current version
- [ ] Test in staging environment
- [ ] Notify users of maintenance window
- [ ] Prepare rollback plan

**Deployment Steps:**
1. Pull latest code
2. Install dependencies
3. Run database migrations
4. Build frontend
5. Upload to S3
6. Invalidate CloudFront cache
7. Restart backend
8. Restart ML service
9. Run smoke tests
10. Monitor for issues

#### Blue-Green Deployment

**Setup:**
1. Create duplicate infrastructure
2. Deploy new version to green environment
3. Test thoroughly
4. Switch traffic to green
5. Monitor
6. Keep blue for rollback

**Traffic Switch:**
```bash
# Update DNS or load balancer
aws elbv2 modify-listener --listener-arn <listener-arn> --default-actions Type=forward,TargetGroupArn=<green-target-group>
```

### 14.2 Rollback Procedures

#### Application Rollback

**Backend Rollback:**
```bash
cd /var/www/voting-system/backend
git checkout <previous-commit>
npm install
pm2 restart voting-backend
```

**Frontend Rollback:**
```bash
cd /var/www/voting-system/frontend
git checkout <previous-commit>
npm run build
aws s3 sync dist/ s3://voting-system-frontend --delete
aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
```

#### Database Rollback

**MongoDB Rollback:**
```bash
mongorestore --uri="mongodb+srv://voting-system-admin:<password>@voting-system-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority" /backup/2026-07-11/mongodb
```

### 14.3 Emergency Procedures

#### Service Outage

**Immediate Actions:**
1. Identify affected service
2. Check logs for errors
3. Restart affected service
4. Monitor for recovery
5. Escalate if unresolved

**Service Restart:**
```bash
pm2 restart all
sudo systemctl restart nginx
```

#### Data Loss

**Immediate Actions:**
1. Stop all writes to database
2. Assess extent of data loss
3. Restore from latest backup
4. Verify data integrity
5. Implement preventive measures

### 14.4 Incident Response

#### Incident Severity Levels

**P1 - Critical:**
- System completely down
- Data breach
- Security incident
- Response time: 15 minutes

**P2 - High:**
- Major functionality degraded
- Performance severely impacted
- Response time: 1 hour

**P3 - Medium:**
- Minor functionality issues
- Performance degradation
- Response time: 4 hours

**P4 - Low:**
- Cosmetic issues
- Documentation errors
- Response time: 24 hours

#### Incident Response Process

1. **Detection:** Monitor alerts
2. **Triage:** Assess severity
3. **Response:** Implement fix
4. **Recovery:** Restore service
5. **Post-Mortem:** Document and learn

### 14.5 Change Management

#### Change Request Process

1. **Submit Change Request:**
   - Description of change
   - Risk assessment
   - Rollback plan
   - Testing plan

2. **Review and Approve:**
   - Technical review
   - Security review
   - Business review

3. **Schedule Change:**
   - Choose maintenance window
   - Notify stakeholders
   - Prepare rollback

4. **Execute Change:**
   - Follow deployment procedure
   - Monitor for issues
   - Document results

#### Change Documentation

**Change Log:**
- Date and time
- Changed by
- Description
- Risk level
- Outcome
- Rollback if needed

---

## Section 15: Documentation and References

### 15.1 Configuration Files Reference

#### Backend Configuration Files

**server.js:**
- Entry point for Express application
- Middleware configuration
- Route registration
- Error handling

**ecosystem.config.js:**
- PM2 process configuration
- Environment variables
- Logging configuration
- Restart policies

**.env:**
- Environment variables
- Secrets
- API keys
- Connection strings

#### ML Service Configuration Files

**face_api.py:**
- Flask application entry point
- API endpoints
- Face recognition logic
- Liveness detection

**gunicorn.conf.py:**
- Gunicorn configuration
- Worker settings
- Timeout settings
- Logging configuration

#### Nginx Configuration Files

**/etc/nginx/sites-available/voting-system:**
- Server blocks
- Upstream configuration
- SSL configuration
- Security headers

**/etc/nginx/nginx.conf:**
- Global Nginx configuration
- Worker processes
- Logging configuration
- Performance tuning

### 15.2 Command Reference

#### System Commands

**System Information:**
```bash
uname -a              # System information
lsb_release -a        # Ubuntu version
free -h               # Memory usage
df -h                 # Disk usage
htop                  # Process monitor
```

**Service Management:**
```bash
sudo systemctl start nginx
sudo systemctl stop nginx
sudo systemctl restart nginx
sudo systemctl status nginx
```

**PM2 Commands:**
```bash
pm2 start server.js --name voting-backend
pm2 stop voting-backend
pm2 restart voting-backend
pm2 delete voting-backend
pm2 status
pm2 logs voting-backend
pm2 monit
```

#### AWS CLI Commands

**S3 Commands:**
```bash
aws s3 ls s3://voting-system-frontend
aws s3 sync dist/ s3://voting-system-frontend
aws s3 cp file.txt s3://bucket/path
```

**CloudFront Commands:**
```bash
aws cloudfront list-distributions
aws cloudfront create-invalidation --distribution-id <ID> --paths "/*"
aws cloudfront get-invalidation --distribution-id <ID> --id <INVALIDATION-ID>
```

**EC2 Commands:**
```bash
aws ec2 describe-instances
aws ec2 start-instances --instance-ids <ID>
aws ec2 stop-instances --instance-ids <ID>
```

#### Database Commands

**MongoDB Commands:**
```bash
mongodump --uri="connection-string" --out=/backup
mongorestore --uri="connection-string" /backup
mongo "connection-string"
```

#### Git Commands

```bash
git clone <repository>
git pull origin main
git status
git log
git checkout <commit-hash>
```

### 15.3 API Reference

#### Authentication Endpoints

**POST /api/auth/register**
- Description: Register new user
- Request Body: { email, password, name }
- Response: { user, token }

**POST /api/auth/login**
- Description: Login user
- Request Body: { email, password }
- Response: { user, token }

**GET /api/auth/google**
- Description: Initiate Google OAuth
- Redirects to Google OAuth page

**GET /api/auth/google/callback**
- Description: Google OAuth callback
- Response: { user, token }

#### Election Endpoints

**GET /api/elections**
- Description: Get all elections
- Response: [ elections ]

**POST /api/elections**
- Description: Create new election (admin only)
- Request Body: { title, description, startDate, endDate, candidates }
- Response: { election }

**GET /api/elections/:id**
- Description: Get election by ID
- Response: { election }

**POST /api/elections/:id/vote**
- Description: Cast vote
- Request Body: { candidateId }
- Response: { success }

#### ML Service Endpoints

**POST /ml/register-face**
- Description: Register face for user
- Request Body: multipart/form-data with image
- Response: { success, faceEncoding }

**POST /ml/verify-face**
- Description: Verify face
- Request Body: multipart/form-data with image and userId
- Response: { success, verified, confidence }

**POST /ml/check-liveness**
- Description: Check liveness
- Request Body: multipart/form-data with image
- Response: { success, live, confidence }

### 15.4 Useful Resources

#### Documentation

**AWS Documentation:**
- https://docs.aws.amazon.com/
- EC2 User Guide
- S3 User Guide
- CloudFront Developer Guide
- MongoDB Atlas Documentation

**Technology Documentation:**
- https://nodejs.org/docs/
- https://expressjs.com/
- https://react.dev/
- https://flask.palletsprojects.com/
- https://docs.mongodb.com/

#### Tools

**Monitoring:**
- CloudWatch
- PM2 Monitor
- Grafana
- Prometheus

**Security:**
- SSL Labs
- OWASP
- Security Headers

#### Communities

**Stack Overflow:**
- https://stackoverflow.com/

**GitHub:**
- https://github.com/

**Reddit:**
- r/devops
- r/aws
- r/node
- r/python

### 15.5 Glossary

**API:** Application Programming Interface - A set of protocols for building and integrating application software

**AWS:** Amazon Web Services - Cloud computing platform

**CDN:** Content Delivery Network - Distributed network of servers that deliver content to users based on their geographic location

**CI/CD:** Continuous Integration/Continuous Deployment - Automation of integration and deployment processes

**EC2:** Elastic Compute Cloud - AWS service that provides resizable compute capacity in the cloud

**JWT:** JSON Web Token - A compact URL-safe means of representing claims to be transferred between two parties

**ML:** Machine Learning - Subset of artificial intelligence that enables systems to learn from data

**MongoDB:** NoSQL database program - Document-oriented database program

**Nginx:** Web server and reverse proxy - High-performance web server and reverse proxy

**OAuth:** Open Authorization - Authorization framework for token-based authentication

**PM2:** Process Manager for Node.js - Production process manager for Node.js applications

**S3:** Simple Storage Service - AWS object storage service

**SSL/TLS:** Secure Sockets Layer/Transport Layer Security - Cryptographic protocols for secure communications

**VPC:** Virtual Private Cloud - Virtual network dedicated to your AWS account

### 15.6 Appendices

#### Appendix A: Port Reference

| Port | Service | Protocol | Access |
|------|---------|----------|--------|
| 22 | SSH | TCP | Restricted |
| 80 | HTTP | TCP | Public |
| 443 | HTTPS | TCP | Public |
| 5000 | Backend API | TCP | Localhost |
| 5001 | ML Service | TCP | Localhost |
| 27017 | MongoDB | TCP | Atlas |

#### Appendix B: Environment Variable Reference

**Backend Environment Variables:**
- PORT: Server port
- NODE_ENV: Environment (development/production)
- MONGODB_URI: MongoDB connection string
- JWT_SECRET: JWT signing secret
- SESSION_SECRET: Session secret
- GOOGLE_CLIENT_ID: Google OAuth client ID
- GOOGLE_CLIENT_SECRET: Google OAuth client secret
- EMAIL_USER: Email service username
- EMAIL_PASSWORD: Email service password

**ML Service Environment Variables:**
- FLASK_APP: Flask application
- FLASK_ENV: Flask environment
- SECRET_KEY: Flask secret key
- FACE_RECOGNITION_TOLERANCE: Face recognition tolerance
- LIVENESS_THRESHOLD: Liveness detection threshold

#### Appendix C: Troubleshooting Quick Reference

**Service won't start:**
1. Check logs: `pm2 logs`
2. Check port conflicts: `sudo lsof -i :5000`
3. Check .env file exists

---

## Deployment Checklist

### Pre-Deployment
- [ ] AWS account configured with appropriate IAM roles
- [ ] EC2 instance launched with Ubuntu 24.04 LTS
- [ ] Security groups configured with correct ports
- [ ] MongoDB Atlas cluster created and configured
- [ ] S3 bucket created for frontend hosting
- [ ] CloudFront distribution created
- [ ] Domain name configured (if using custom domain)

### Backend Deployment
- [ ] Backend code deployed to EC2
- [ ] Node.js dependencies installed
- [ ] Environment variables configured (.env)
- [ ] PM2 configured and running
- [ ] Backend health check passing: `curl http://localhost:5000/api/health`
- [ ] MongoDB connection verified
- [ ] Google OAuth configured
- [ ] Email service configured

### ML Service Deployment
- [ ] ML service code deployed to EC2
- [ ] Python dependencies installed (OpenCV, face_recognition)
- [ ] Virtual environment created
- [ ] Environment variables configured (.env)
- [ ] Gunicorn configured and running
- [ ] Systemd service configured
- [ ] ML service health check passing: `curl http://localhost:5001/health`
- [ ] Face recognition model loaded
- [ ] Liveness detection working

### Frontend Deployment
- [ ] Frontend built with production configuration
- [ ] Environment variables configured (VITE_API_URL=/api, VITE_ML_URL=/ml)
- [ ] Build artifacts uploaded to S3
- [ ] CloudFront configured with S3 origin
- [ ] CloudFront behaviors configured:
  - [ ] Default (*) → S3 origin
  - [ ] /api/* → Backend origin
  - [ ] /ml/* → ML service origin
- [ ] CloudFront cache invalidated
- [ ] Frontend accessible via CloudFront URL

### CloudFront Configuration
- [ ] Distribution deployed and active
- [ ] SSL/TLS certificate configured
- [ ] Error pages configured for SPA routing (403/404 → /index.html)
- [ ] Cache policies configured appropriately
- [ ] Origin access control (OAI) configured
- [ ] DNS records configured (if using custom domain)

### Security Configuration
- [ ] Security groups verified
- [ ] IAM roles verified
- [ ] Environment variables secured (file permissions)
- [ ] Secrets generated and stored securely
- [ ] HTTPS enforced
- [ ] Security headers configured
- [ ] Rate limiting configured

### Testing and Verification
- [ ] All health checks passing
- [ ] OAuth working
- [ ] Face Recognition working
- [ ] Liveness Detection working
- [ ] Email sending working
- [ ] MongoDB Atlas connected
- [ ] PM2 running
- [ ] ML service running
- [ ] HTTPS enabled
- [ ] Health endpoints verified
- [ ] CloudFront invalidated

---

## Production Verification Checklist

### Frontend Verification
- [ ] Frontend loads at https://d3uiapcq065by7.cloudfront.net
- [ ] No console errors in browser
- [ ] All static assets loading correctly
- [ ] Mobile responsive design working
- [ ] No localhost references in production build
- [ ] No /api/api routes in API calls
- [ ] Environment variables correctly set (VITE_API_URL=/api, VITE_ML_URL=/ml)

### Authentication Verification
- [ ] Login works with Google OAuth
- [ ] JWT token generation working
- [ ] Session management working
- [ ] Logout working
- [ ] Token refresh working
- [ ] Protected routes accessible only with valid token

### API Verification
- [ ] API health check passing: https://d3uiapcq065by7.cloudfront.net/api/health
- [ ] All API endpoints responding correctly
- [ ] CORS configured properly
- [ ] Error handling working
- [ ] Request validation working
- [ ] Rate limiting working

### ML Service Verification
- [ ] ML health check passing: https://d3uiapcq065by7.cloudfront.net/ml/health
- [ ] Face registration working
- [ ] Face verification working
- [ ] Liveness detection working
- [ ] ML service responding within acceptable time (< 2s)
- [ ] Error handling for ML failures

### Voting Flow Verification
- [ ] Election creation working
- [ ] Candidate registration working
- [ ] Voter registration working
- [ ] Face verification during voting working
- [ ] Vote casting working
- [ ] Duplicate vote prevention working
- [ ] Real-time results working

### Admin Dashboard Verification
- [ ] Admin dashboard accessible
- [ ] Election management working
- [ ] Voter management working
- [ ] Results viewing working
- [ ] Report generation working
- [ ] Audit logs accessible

### Security Verification
- [ ] HTTPS enforced on all endpoints
- [ ] Security headers present
- [ ] Input validation working
- [ ] SQL injection protection working
- [ ] XSS protection working
- [ ] CSRF protection working
- [ ] Rate limiting active
- [ ] No sensitive data in frontend bundle

### Performance Verification
- [ ] Frontend load time < 3s
- [ ] API response time < 2s
- [ ] ML service response time < 2s
- [ ] No memory leaks in backend
- [ ] No memory leaks in ML service
- [ ] Database queries optimized

### Monitoring Verification
- [ ] PM2 monitoring working
- [ ] Gunicorn logging working
- [ ] Nginx logging working
- [ ] Error tracking configured
- [ ] Uptime monitoring configured
- [ ] Alert notifications working

### Backup Verification
- [ ] MongoDB Atlas backups enabled
- [ ] S3 versioning enabled
- [ ] Log rotation configured
- [ ] Backup restoration tested
- [ ] Disaster recovery procedure documented

---

#### Appendix C: Troubleshooting Quick Reference (Continued)

**Service won't start:**
4. Restart service: `pm2 restart`

**Database connection failed:**
1. Check MongoDB URI
2. Check IP whitelist
3. Check cluster status
4. Test connection manually

**SSL certificate error:**
1. Check certificate expiry: `sudo certbot certificates`
2. Renew certificate: `sudo certbot renew`
3. Restart Nginx: `sudo systemctl restart nginx`

**High CPU usage:**
1. Identify process: `htop`
2. Optimize code
3. Scale horizontally
4. Upgrade instance

#### Appendix D: Contact Information

**Development Team:**
- Developer: Maharaja M
- Email: [your-email@example.com]
- GitHub: [your-github-username]

**Emergency Contacts:**
- System Administrator: [contact]
- Database Administrator: [contact]
- Security Team: [contact]

#### Appendix E: Change Log

**Version 1.0 - July 12, 2026**
- Initial deployment handbook
- Complete AWS infrastructure setup
- Application deployment procedures
- Monitoring and alerting configuration
- Backup and recovery procedures

---

## Conclusion

This deployment handbook provides comprehensive guidance for deploying, maintaining, and operating the AI-Powered Secure Voting System in a production environment. Following these procedures ensures a secure, reliable, and scalable deployment that meets the requirements for conducting secure online elections.

### Key Takeaways

1. **Infrastructure as Foundation:** Proper AWS infrastructure setup is critical for system reliability and security
2. **Security First:** Implement security at every layer - network, application, data, and access
3. **Monitoring is Essential:** Comprehensive monitoring enables proactive issue detection and resolution
4. **Backup and Recovery:** Regular backups and tested recovery procedures are insurance against data loss
5. **Documentation Matters:** Maintain accurate documentation to ensure operational continuity

### Next Steps

1. Complete all manual configuration steps
2. Perform thorough testing in staging environment
3. Conduct security audit and penetration testing
4. Train operations team on procedures
5. Establish monitoring and alerting
6. Document any customizations or deviations

### Continuous Improvement

Regularly review and update this handbook to reflect:
- System changes and upgrades
- Lessons learned from incidents
- New security best practices
- Performance optimizations
- Team feedback and suggestions

---

**Document End**

For questions or issues related to this deployment handbook, please contact the development team or refer to the additional documentation in the `/docs` directory of the project repository.
