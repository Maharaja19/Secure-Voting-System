# SYSTEM ARCHITECTURE
## Secure Campus Voting System with Face Recognition

**Document Version**: 1.0  
**Last Updated**: June 13, 2026  
**Architecture Type**: Microservices with Monolithic Backend

---

# TABLE OF CONTENTS

1. [High-Level Architecture](#high-level-architecture)
2. [Component Architecture](#component-architecture)
3. [Data Flow Architecture](#data-flow-architecture)
4. [Technology Stack](#technology-stack)
5. [Deployment Architecture](#deployment-architecture)
6. [Security Architecture](#security-architecture)
7. [Scalability Architecture](#scalability-architecture)
8. [Monitoring & Logging](#monitoring--logging)

---

# HIGH-LEVEL ARCHITECTURE

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    SECURE CAMPUS VOTING SYSTEM                   │
│                     with Face Recognition                        │
└─────────────────────────────────────────────────────────────────┘

                    ┌──────────────┐
                    │   Browsers  │
                    │  (Election Commissioner/  │
                    │   Voters) │
                    └──────┬───────┘
                           │
                           │ HTTPS/WSS
                           │
                    ┌──────▼───────┐
                    │   Frontend   │
                    │   (React)    │
                    │   Port:3000  │
                    └──────┬───────┘
                           │
                           │ HTTP/REST API
                           │ JWT Auth
                           │
              ┌────────────▼────────────┐
              │      API Gateway        │
              │     (Nginx/Optional)    │
              └────────────┬────────────┘
                           │
                           │
              ┌────────────▼────────────┐
              │      Backend            │
              │   (Node.js/Express)     │
              │      Port:5000          │
              └────────────┬────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         │                 │                 │
    ┌────▼────┐     ┌─────▼─────┐    ┌─────▼─────┐
    │ MongoDB │     │   Redis   │    │ Python ML │
    │ Port:27017│   │ Port:6379 │    │ Port:5001 │
    └──────────┘     └───────────┘    └───────────┘
```

## Architecture Layers

### Presentation Layer
- **Technology**: React 18.2.0 with Vite 5.1.0
- **Responsibility**: User interface, client-side routing, state management
- **Components**: 
  - SPA (Single Page Application)
  - Client-side routing (React Router)
  - Real-time UI updates
  - Webcam integration

### Application Layer
- **Technology**: Node.js with Express 4.18.2
- **Responsibility**: Business logic, API endpoints, authentication
- **Components**:
  - RESTful API
  - JWT authentication
  - Session management
  - Request validation
  - Rate limiting

### Data Layer
- **Technology**: MongoDB with Mongoose 8.0.3
- **Responsibility**: Data persistence, relationships, indexing
- **Components**:
  - Document storage
  - ODM mapping
  - Query optimization
  - Data relationships

### ML Layer
- **Technology**: Python 3.8+ with Flask 2.3.3
- **Responsibility**: Face recognition, biometric verification
- **Components**:
  - Face detection
  - Feature extraction
  - Similarity comparison
  - Encoding generation

### Integration Layer
- **Technology**: Axios, Nodemailer, Redis
- **Responsibility**: External service communication
- **Components**:
  - HTTP client
  - Email service (SMTP)
  - Caching layer
  - PDF generation

---

# COMPONENT ARCHITECTURE

## Frontend Components

### Core Application Structure
```
frontend/
├── src/
│   ├── components/          # Reusable UI components
│   │   ├── CreateElectionForm.jsx
│   │   ├── EditElectionForm.jsx
│   │   ├── ElectionList.jsx
│   │   ├── UploadExcelForm.jsx
│   │   ├── VoterManagement.jsx
│   │   ├── ElectionReports.jsx
│   │   ├── LiveElectionStats.jsx
│   │   ├── EnhancedElectionResults.jsx
│   │   ├── FaceCapture.jsx
│   │   ├── Navbar.jsx
│   │   ├── ProtectedRoute.jsx
│   │   └── CountdownTimer.jsx
│   ├── pages/              # Page-level components
│   │   ├── LandingPage.jsx
│   │   ├── ElectionCommissionerLogin.jsx
│   │   ├── VoterLogin.jsx
│   │   ├── ElectionCommissionerDashboard.jsx
│   │   ├── VoterDashboard.jsx
│   │   ├── FaceVerification.jsx
│   │   ├── ElectionDetailsPage.jsx
│   │   └── ElectionResultsPage.jsx
│   ├── context/            # React Context providers
│   │   └── AuthContext.jsx
│   ├── services/           # API services
│   │   └── api.js
│   ├── utils/              # Utility functions
│   │   └── debugAuth.js
│   ├── styles/             # CSS modules
│   │   └── *.module.css
│   ├── App.jsx             # Main application component
│   └── main.jsx            # Application entry point
├── public/                 # Static assets
├── index.html              # HTML template
├── vite.config.js          # Vite configuration
└── package.json            # Dependencies
```

### Component Hierarchy
```
App
├── AuthProvider (Context)
│   ├── Router
│   │   ├── LandingPage
│   │   ├── ElectionCommissionerLogin
│   │   │   └── Election Commissioner Authentication
│   │   ├── VoterLogin
│   │   │   └── Voter Authentication
│   │   ├── ElectionCommissionerDashboard (Protected)
│   │   │   ├── Navbar
│   │   │   ├── CreateElectionForm
│   │   │   ├── ElectionList
│   │   │   ├── UploadExcelForm
│   │   │   ├── VoterManagement
│   │   │   ├── ElectionReports
│   │   │   └── LiveElectionStats
│   │   ├── VoterDashboard (Protected)
│   │   │   ├── Navbar
│   │   │   ├── VotingInterface
│   │   │   └── CountdownTimer
│   │   ├── FaceVerification (Protected)
│   │   │   └── FaceCapture
│   │   ├── ElectionDetailsPage (Protected)
│   │   └── ElectionResultsPage (Protected)
│   └── PageTransition (Animation wrapper)
```

---

## Backend Components

### Backend Structure
```
backend/
├── config/                 # Configuration files
│   ├── db.js              # MongoDB connection
│   ├── jwt.js             # JWT configuration
│   └── passport.js        # Passport configuration
├── controllers/            # Business logic
│   ├── electionController.js
│   ├── commissionerController.js
│   ├── voterController.js
│   ├── voterController.js
│   └── faceController.js
├── middleware/             # Request processing
│   ├── authMiddleware.js
│   ├── roleMiddleware.js
│   ├── otpMiddleware.js
│   ├── timeMiddleware.js
│   ├── sanitizeMiddleware.js
│   └── validationMiddleware.js
├── models/                 # Data models
│   ├── Voter.js
│   ├── Election Commissioner.js
│   ├── Election.js
│   ├── Vote.js
│   └── AuditLog.js
├── routes/                 # API routes
│   ├── authRoutes.js
│   ├── electionRoutes.js
│   ├── commissionerRoutes.js
│   ├── voterAuthRoutes.js
│   ├── voterRoutes.js
│   └── faceRoutes.js
├── services/               # Business services
│   ├── auditService.js
│   └── pdfScheduler.js
├── security/               # Security utilities
│   ├── encryptionService.js
│   ├── rateLimiter.js
│   └── mfaService.js
├── utils/                  # Utility functions
│   ├── emailService.js
│   ├── excelParser.js
│   ├── otpGenerator.js
│   ├── referralCode.js
│   ├── smsService.js
│   └── timeUtils.js
├── cache/                  # Caching layer
│   └── redisClient.js
├── events/                 # Event handlers
├── gateway/                # API gateway logic
├── reports/                # Generated reports
├── uploads/                # Uploaded files
├── test/                   # Test files
├── .env                    # Environment variables
├── server.js               # Application entry point
└── package.json            # Dependencies
```

### Middleware Pipeline
```
Incoming Request
    ↓
CORS Middleware
    ↓
JSON Parser
    ↓
Sanitize Middleware (XSS prevention)
    ↓
Rate Limiting (IP-based)
    ↓
Session Middleware (if applicable)
    ↓
Passport Initialize
    ↓
Route Handler
    ↓
Auth Middleware (JWT verification)
    ↓
Role Middleware (Authorization)
    ↓
Time Middleware (Voting window check)
    ↓
OTP Middleware (OTP validation)
    ↓
Validation Middleware (Input validation)
    ↓
Controller (Business logic)
    ↓
Response
```

---

## ML Service Components

### Python ML Service Structure
```
ml-service/
├── face_api.py             # Flask application
├── requirements.txt        # Python dependencies
├── README.md              # Service documentation
├── start.sh               # Unix startup script
├── start.ps1              # Windows startup script
└── venv/                  # Virtual environment
```

### ML Processing Pipeline
```
Image Input (Base64)
    ↓
Base64 Decoder
    ↓
PIL Image Conversion
    ↓
RGB Conversion
    ↓
Image Resizing (max 1024px)
    ↓
NumPy Array Conversion
    ↓
Face Detection (dlib HOG/CNN)
    ↓
Face Encoding (128D vector)
    ↓
Comparison (Euclidean distance)
    ↓
Similarity Calculation
    ↓
Threshold Check (0.6)
    ↓
Result (verified + confidence)
```

---

# DATA FLOW ARCHITECTURE

## Authentication Flow

### Election Commissioner Login Flow
```
Election Commissioner (Browser)
    ↓ Enter credentials
Frontend (React)
    ↓ POST /api/commissioner/login
Backend (Express)
    ↓ Validate email/password
    ↓ bcrypt.compare()
    ↓ Generate JWT
    ↓ Return token
Frontend
    ↓ Store in localStorage
    ↓ Redirect to dashboard
```

### Voter Login Flow
```
Voter (Browser)
    ↓ Enter email + referral code
Frontend (React)
    ↓ POST /api/voter/login
Backend (Express)
    ↓ Validate referral code
    ↓ Find election
    ↓ Find voter
    ↓ Validate domain
    ↓ Check voted status
    ↓ Generate OTP
    ↓ Hash OTP (bcrypt)
    ↓ Send email (Nodemailer)
    ↓ Generate JWT
    ↓ Return token
Frontend
    ↓ Store token
    ↓ Redirect to face verification
```

### Face Verification Flow
```
Voter (Browser)
    ↓ Allow camera
Frontend (React Webcam)
    ↓ Capture photo
    ↓ Base64 encode
    ↓ POST /api/face/verify
Backend (Express)
    ↓ Fetch voter.faceEncoding
    ↓ Proxy to Python
Python ML Service (Flask)
    ↓ Decode image
    ↓ Detect face
    ↓ Generate encoding
    ↓ Compare with stored
    ↓ Calculate distance
    ↓ Return result
Backend
    ↓ Update verification status
    ↓ Return to frontend
Frontend
    ↓ If verified: Allow voting
    ↓ If not: Retry
```

## Voting Flow

### Vote Casting Flow
```
Voter (Browser)
    ↓ Select candidates
    ↓ Enter OTP
Frontend (React)
    ↓ POST /api/election/batch-vote
Backend (Express)
    ↓ authMiddleware (JWT)
    ↓ roleMiddleware (voter)
    ↓ timeMiddleware (window check)
    ↓ otpMiddleware (OTP validation)
    ↓ Check not voted
    ↓ Begin transaction
    ↓ Create Vote documents
    ↓ Increment candidate counts
    ↓ Mark voter voted
    ↓ Mark OTP used
    ↓ Commit transaction
    ↓ Send confirmation email
    ↓ Return success
Frontend
    ↓ Display success with confetti
    ↓ Redirect to results
```

## Report Generation Flow

### PDF Report Generation
```
Scheduler (node-schedule)
    ↓ Trigger at resultTime
Backend Service
    ↓ Query election data
    ↓ Query vote counts
    ↓ Generate PDF (PDFKit)
    ↓ Save to /reports
    ↓ Update election.reportPath
    ↓ Update election.reportGenerated
Email Service
    ↓ Attach PDF
    ↓ Send to commissioner
    ↓ Update election.resultsEmailSent
Election Commissioner
    ↓ Download report from dashboard
```

---

# TECHNOLOGY STACK

## Frontend Technology Stack

### Core Framework
- **React**: 18.2.0 - Component-based UI library
- **Vite**: 5.1.0 - Fast build tool and dev server
- **React Router DOM**: 7.10.1 - Client-side routing

### UI Libraries
- **Framer Motion**: 12.23.26 - Animation library
- **Lucide React**: 0.561.0 - Icon library
- **Canvas Confetti**: 1.9.4 - Celebration effects
- **React Webcam**: 7.2.0 - Camera access component
- **React Toastify**: 11.0.5 - Notification system

### State Management
- **React Context**: Global state (authentication)
- **useState**: Component state
- **useEffect**: Side effects

### HTTP Client
- **Axios**: 1.13.2 - Promise-based HTTP client

### Development Tools
- **ESLint**: 8.56.0 - Code linting
- **PropTypes**: 15.8.1 - Type checking

---

## Backend Technology Stack

### Core Framework
- **Node.js**: Latest LTS - JavaScript runtime
- **Express**: 4.18.2 - Web framework

### Database
- **MongoDB**: Latest - NoSQL document database
- **Mongoose**: 8.0.3 - ODM for MongoDB

### Authentication & Security
- **JWT**: 9.0.2 - Token-based authentication
- **bcryptjs**: 2.4.3 - Password hashing
- **Passport**: 0.7.0 - Authentication middleware
- **passport-google-oauth20**: 2.0.0 - Google OAuth
- **express-session**: 1.18.2 - Session management
- **speakeasy**: 2.0.0 - TOTP/MFA

### Middleware
- **CORS**: 2.8.5 - Cross-origin resource sharing
- **express-rate-limit**: 6.7.0 - Rate limiting
- **express-validator**: 7.3.1 - Input validation
- **multer**: 2.0.2 - File upload handling

### Utilities
- **dotenv**: 16.3.1 - Environment configuration
- **validator**: 13.15.26 - Data validation
- **nodemailer**: 7.0.11 - Email service
- **xlsx**: 0.18.5 - Excel processing
- **qrcode**: 1.5.4 - QR code generation
- **pdfkit**: 0.17.2 - PDF generation
- **redis**: 4.6.5 - Caching (optional)

### Development Tools
- **nodemon**: 3.0.2 - Auto-reload dev server
- **jest**: 30.4.2 - Testing framework

---

## ML/Python Technology Stack

### Core Framework
- **Python**: 3.8+ - Programming language
- **Flask**: 2.3.3 - Web framework
- **gunicorn**: 21.2.0 - Production WSGI server
- **flask-cors**: 4.0.0 - CORS support

### Face Recognition
- **face_recognition**: 1.3.0 - Face recognition library (dlib-based)

### Image Processing
- **Pillow**: 9.0.0+ - Image processing
- **numpy**: 1.24.3 - Numerical computing

---

# DEPLOYMENT ARCHITECTURE

## Development Environment

### Local Development
```
┌─────────────────────────────────────────┐
│         Developer Machine                │
├─────────────────────────────────────────┤
│  Terminal 1: Frontend                   │
│  cd frontend && npm start              │
│  → http://localhost:3000               │
├─────────────────────────────────────────┤
│  Terminal 2: Backend                   │
│  cd backend && npm start               │
│  → http://localhost:5000               │
├─────────────────────────────────────────┤
│  Terminal 3: ML Service                 │
│  cd ml-service && ./start.sh          │
│  → http://localhost:5001               │
├─────────────────────────────────────────┤
│  Terminal 4: Database (optional)        │
│  mongod --dbpath ./data                │
│  → mongodb://localhost:27017          │
└─────────────────────────────────────────┘
```

### Environment Variables
```env
# Backend (.env)
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
MONGODB_URI=mongodb://localhost:27017/voting-system
JWT_SECRET=your-secret-key
SESSION_SECRET=your-session-secret
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email
EMAIL_PASSWORD=your-email-password
FACE_RECOGNITION_API_URL=http://localhost:5001
FACE_VERIFICATION_REQUIRED=true
FACE_VERIFICATION_EXPIRY_MINUTES=30
REDIS_ENABLED=false

# Frontend (.env)
VITE_API_URL=http://localhost:5000
```

---

## Production Architecture

### Recommended Production Setup
```
┌─────────────────────────────────────────┐
│              Internet                    │
└──────────────┬──────────────────────────┘
               │
               │ HTTPS (SSL/TLS)
               │
    ┌──────────▼──────────┐
    │   Load Balancer     │
    │   (AWS ALB/Nginx)   │
    └──────────┬──────────┘
               │
               │
    ┌──────────▼──────────┐
    │   Reverse Proxy     │
    │   (Nginx/HAProxy)   │
    └──────────┬──────────┘
               │
       ┌───────┴───────┐
       │               │
┌──────▼──────┐ ┌─────▼─────┐
│  Frontend   │ │  Backend  │
│  (Vercel/   │ │  (EC2/    │
│   Netlify)  │ │   Heroku) │
└─────────────┘ └─────┬─────┘
                     │
           ┌─────────┼─────────┐
           │         │         │
    ┌──────▼──┐ ┌───▼────┐ ┌──▼────┐
    │ MongoDB │ │  Redis │ │  ML   │
    │ (Atlas) │ │ (Elasti│ │Service│
    │         │ │ Cache) │ │(EC2)  │
    └─────────┘ └────────┘ └───────┘
```

### Deployment Platforms

#### Frontend Options
- **Vercel**: Recommended for React apps
- **Netlify**: Alternative with similar features
- **AWS S3 + CloudFront**: Static hosting with CDN
- **Nginx**: Self-hosted option

#### Backend Options
- **AWS EC2**: Full control, scalable
- **Heroku**: Easy deployment, managed
- **DigitalOcean**: Cost-effective VPS
- **Google Cloud Platform**: Enterprise features

#### Database Options
- **MongoDB Atlas**: Managed MongoDB service
- **AWS DocumentDB**: AWS MongoDB-compatible
- **Self-hosted MongoDB**: Full control

#### ML Service Options
- **AWS EC2 with GPU**: For faster processing
- **Heroku**: Simple deployment
- **Google Cloud Run**: Serverless containers
- **Docker**: Containerized deployment

---

# SECURITY ARCHITECTURE

## Security Layers

### Network Security
- **HTTPS/TLS**: Encrypted communication
- **SSL/TLS Certificates**: Let's Encrypt or paid certificates
- **Firewall Rules**: Restrict database access
- **VPC**: Isolate services in cloud

### Application Security
- **JWT Authentication**: Token-based auth
- **Session Management**: Secure cookies
- **Rate Limiting**: Prevent brute force
- **Input Validation**: Sanitize all inputs
- **XSS Protection**: Content Security Policy
- **CSRF Protection**: Token-based CSRF

### Data Security
- **Password Hashing**: bcrypt (10 rounds)
- **OTP Hashing**: bcrypt (12 rounds)
- **Field Encryption**: AES-256-GCM for sensitive fields
- **Biometric Data**: 128D encodings only (no raw images)
- **Database Encryption**: At-rest encryption

### API Security
- **CORS Configuration**: Restrict origins
- **API Key Management**: Environment variables
- **Request Signing**: For sensitive operations
- **API Versioning**: Backward compatibility

### Monitoring Security
- **Audit Logging**: All security events
- **Intrusion Detection**: Anomaly monitoring
- **Log Analysis**: Security event correlation
- **Alerting**: Real-time security alerts

---

# SCALABILITY ARCHITECTURE

## Horizontal Scaling

### Backend Scaling
```
┌─────────────────────────────────────────┐
│          Load Balancer                   │
└──────────┬──────────────────────────────┘
           │
    ┌──────┴──────┬──────────┬──────────┐
    │             │          │          │
┌───▼───┐   ┌───▼───┐  ┌───▼───┐  ┌───▼───┐
│Backend│   │Backend│  │Backend│  │Backend│
│  #1   │   │  #2   │  │  #3   │  │  #4   │
└───────┘   └───────┘  └───────┘  └───────┘
    │           │          │          │
    └───────────┴──────────┴──────────┘
                    │
            ┌───────▼───────┐
            │   Shared DB   │
            │   (MongoDB)   │
            └───────────────┘
```

### Stateless Design
- JWT authentication (no session storage)
- Redis for distributed caching
- Stateless API endpoints
- Shared database cluster

### Database Scaling
- **Replica Sets**: Read scaling
- **Sharding**: Write scaling
- **Indexing**: Query optimization
- **Connection Pooling**: Efficient connections

---

## Vertical Scaling

### Resource Optimization
- **Code Optimization**: Reduce CPU usage
- **Memory Management**: Efficient data structures
- **Database Indexing**: Faster queries
- **Caching**: Reduce database load
- **CDN**: Static asset delivery

### Performance Monitoring
- **APM Tools**: New Relic, DataDog
- **Log Analysis**: ELK Stack
- **Metrics Collection**: Prometheus + Grafana
- **Load Testing**: k6, Artillery

---

# MONITORING & LOGGING

## Logging Architecture

### Application Logs
```
┌─────────────────────────────────────────┐
│         Application Logs                │
├─────────────────────────────────────────┤
│  - Access logs (Nginx)                 │
│  - Application logs (Node.js)          │
│  - Error logs (Exceptions)             │
│  - Audit logs (Security events)        │
│  - Performance logs (Response times)    │
└─────────────────────────────────────────┘
           │
           │
    ┌──────▼──────┐
    │  Log Shipper │
    │  (Filebeat/  │
    │   Fluentd)   │
    └──────┬──────┘
           │
    ┌──────▼──────┐
    │   Central    │
    │   Logging    │
    │   (ELK)      │
    └─────────────┘
```

### Log Types
- **Access Logs**: HTTP requests, response codes, timing
- **Application Logs**: Business events, errors, warnings
- **Audit Logs**: Security events, user actions, authentication
- **Performance Logs**: Response times, database queries, API calls

---

## Monitoring Architecture

### Health Monitoring
```
┌─────────────────────────────────────────┐
│          Monitoring Stack                │
├─────────────────────────────────────────┤
│  Metrics Collection                      │
│  - Application metrics (custom)          │
│  - System metrics (CPU, Memory)         │
│  - Database metrics (connections, queries)│
│  - Network metrics (bandwidth, latency) │
├─────────────────────────────────────────┤
│  Alerting                               │
│  - Threshold-based alerts               │
│  - Anomaly detection                    │
│  - Multi-channel notifications          │
├─────────────────────────────────────────┤
│  Dashboards                             │
│  - Real-time metrics                    │
│  - Historical trends                    │
│  - Service health                       │
└─────────────────────────────────────────┘
```

### Monitoring Tools
- **Prometheus**: Metrics collection
- **Grafana**: Visualization
- **New Relic**: APM
- **DataDog**: Infrastructure monitoring
- **Uptime Robot**: Availability monitoring

---

## Alerting Strategy

### Alert Levels
- **Critical**: Service down, database unavailable
- **High**: Security breach, performance degradation
- **Medium**: High error rates, resource exhaustion
- **Low**: Informational warnings

### Alert Channels
- **Email**: Primary notification
- **Slack**: Team communication
- **SMS**: Critical alerts only
- **PagerDuty**: On-call escalation

---

# CONCLUSION

The Secure Campus Voting System architecture follows a modern, scalable pattern with clear separation of concerns. The system is designed to be:

- **Secure**: Multi-layer security with biometric verification
- **Scalable**: Horizontal and vertical scaling options
- **Maintainable**: Modular architecture with clear boundaries
- **Observable**: Comprehensive logging and monitoring
- **Resilient**: Stateless design with redundancy options

The architecture supports the current requirements and provides a foundation for future enhancements and scaling.

---

**Document Owner**: Development Team  
**Last Review**: June 13, 2026  
**Next Review**: After major architecture changes
