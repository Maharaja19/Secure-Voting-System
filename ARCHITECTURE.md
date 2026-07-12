# Face Recognition System Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    SECURE CAMPUS VOTING SYSTEM                   │
│                     with Face Recognition                        │
└─────────────────────────────────────────────────────────────────┘

┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│   Frontend   │         │    Backend   │         │  Face API    │
│   (React)    │◄───────►│   (Node.js)  │◄───────►│   (Python)   │
│  Port: 3000  │         │  Port: 5000  │         │  Port: 5001  │
└──────────────┘         └──────────────┘         └──────────────┘
       │                        │                        │
       │                        │                        │
       ▼                        ▼                        ▼
┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│   Browser    │         │   MongoDB    │         │   face_      │
│   Webcam     │         │   Database   │         │   recognition│
└──────────────┘         └──────────────┘         └──────────────┘
```

---

## Authentication Flow

### Voter Voting Flow (NEW with Face Recognition)

```
┌─────────┐
│ Voter │
└────┬────┘
     │
     │ 1. Login with Email + Referral Code
     ▼
┌─────────────────────────────────┐
│  Voter Login Page             │
│  - Enter email                  │
│  - Enter referral code          │
└────────┬────────────────────────┘
         │
         │ 2. Send OTP to Email
         ▼
┌─────────────────────────────────┐
│  OTP Verification Page          │
│  - Enter 6-digit OTP            │
└────────┬────────────────────────┘
         │
         │ 3. Verify OTP
         ▼
┌─────────────────────────────────┐
│  Face Verification Page (NEW)   │
│  - Camera access                │
│  - Real-time preview            │
│  - Face positioning guide       │
└────────┬────────────────────────┘
         │
         │ 4. Capture Photo & Verify
         ▼
┌─────────────────────────────────┐
│  Python Face API                │
│  - Generate face encoding       │
│  - Compare with stored encoding │
│  - Return verification result   │
└────────┬────────────────────────┘
         │
         │ 5. Verification Success
         ▼
┌─────────────────────────────────┐
│  Voter Dashboard              │
│  - View candidates              │
│  - Cast votes                   │
│  - Submit with OTP              │
└────────┬────────────────────────┘
         │
         │ 6. Vote Successfully Cast
         ▼
┌─────────────────────────────────┐
│  Success Page                   │
│  - Confetti animation           │
│  - Logout automatically         │
└─────────────────────────────────┘
```

### Already Voted Voter Flow

```
Voter Login → OTP Check → View-Only Dashboard
                              (No face verification needed)
```

---

## Component Architecture

### Frontend Components

```
App.jsx
├── LandingPage
├── ElectionCommissionerLogin
├── VoterLogin
├── FaceVerification (NEW)
│   └── FaceCapture (NEW)
├── ElectionCommissionerDashboard
│   └── VoterManagement (Upload photos)
└── VoterDashboard
    └── Voting Interface
```

### Backend Routes

```
/api/
├── /voter
│   ├── POST /login           - Voter login with OTP
│   └── POST /verify-otp      - Verify OTP
├── /face (NEW)
│   ├── POST /upload          - Upload face encoding (Election Commissioner)
│   ├── POST /verify          - Verify face (Voter)
│   ├── GET  /status          - Check status (Voter)
│   └── POST /generate-encoding - Generate encoding (Election Commissioner)
├── /election
│   ├── POST /batch-vote      - Cast votes (Protected by face check)
│   └── POST /vote            - Single vote (Protected by face check)
└── /voters
    └── CRUD operations       - Manage voters (with photos)
```

### Python Service Endpoints

```
Face API (Port 5001)
├── GET  /health              - Health check
├── POST /verify-face         - Verify captured face
└── POST /encode-face         - Generate face encoding
```

---

## Data Flow Diagrams

### Face Verification Process

```
┌─────────────┐
│   Voter   │
└──────┬──────┘
       │ 1. Opens camera
       ▼
┌─────────────────┐
│  React Webcam   │
│  - Live feed    │
│  - Preview      │
└──────┬──────────┘
       │ 2. Captures photo
       ▼
┌─────────────────┐
│  Base64 Image   │
│  (JPEG format)  │
└──────┬──────────┘
       │ 3. Sends to backend
       ▼
┌─────────────────┐
│  Node.js API    │
│  POST /face/verify
└──────┬──────────┘
       │ 4. Forwards to Python
       ▼
┌─────────────────┐
│  Flask API      │
│  POST /verify-face
└──────┬──────────┘
       │ 5. Process image
       ▼
┌─────────────────────────────┐
│  Face Recognition Library   │
│  - Detect face              │
│  - Generate 128D encoding   │
│  - Compare with stored      │
│  - Calculate similarity     │
└──────┬──────────────────────┘
       │ 6. Return result
       ▼
┌─────────────────┐
│  Response JSON  │
│  {              │
│    verified: T  │
│    confidence:  │
│    distance:    │
│  }              │
└─────────────────┘
```

### Voter Registration with Photo

```
┌─────────────┐
│   Election Commissioner   │
└──────┬──────┘
       │ 1. Upload Excel with photo paths
       ▼
┌─────────────────┐
│  Excel Parser   │
│  - Read data    │
│  - Extract paths│
└──────┬──────────┘
       │ 2. Load photos
       ▼
┌─────────────────┐
│  Image Files    │
│  or URLs        │
└──────┬──────────┘
       │ 3. Generate encodings
       ▼
┌─────────────────┐
│  Python API     │
│  POST /encode-face
└──────┬──────────┘
       │ 4. Get 128D array
       ▼
┌─────────────────┐
│  Face Encoding  │
│  [Number] (128) │
└──────┬──────────┘
       │ 5. Store in database
       ▼
┌─────────────────┐
│  MongoDB        │
│  Voter Model  │
│  - faceEncoding │
│  - faceVerified │
└─────────────────┘
```

---

## Database Schema

### Voter Model (Updated)

```javascript
Voter {
  // Existing Fields
  _id: ObjectId
  name: String
  email: String
  rollNumber: String
  phone: String
  otp: String (hashed)
  plainOtp: String
  otpExpiry: Date
  otpUsed: Boolean
  votes: Map<String, Boolean>
  electionId: ObjectId
  
  // NEW Face Recognition Fields
  faceEncoding: [Number]        // Array of 128 floats
  faceVerified: Boolean         // Current verification status
  faceVerificationExpiry: Date  // Session expiry timestamp
}
```

---

## Security Layers

```
┌─────────────────────────────────────┐
│  Layer 1: Email Domain Validation   │
├─────────────────────────────────────┤
│  Layer 2: Referral Code Auth        │
├─────────────────────────────────────┤
│  Layer 3: OTP Verification          │
├─────────────────────────────────────┤
│  Layer 4: Face Recognition (NEW) │
├─────────────────────────────────────┤
│  Layer 5: JWT Token Auth            │
├─────────────────────────────────────┤
│  Layer 6: Role-Based Access         │
└─────────────────────────────────────┘
```

---

## Session Management

### Face Verification Session

```
┌──────────────┐
│ Verification │
│ Successful   │
└──────┬───────┘
       │
       │ Set faceVerified = true
       │ Set faceVerificationExpiry = now + 30min
       ▼
┌──────────────┐
│ Active       │
│ Session      │◄──── Check on every vote attempt
└──────┬───────┘
       │
       │ Session expires after 30 minutes
       │ Or after voting completes
       ▼
┌──────────────┐
│ Expired      │
│ Reset to     │
│ faceVerified │
│ = false      │
└──────────────┘
```

---

## Error Handling Flow

```
┌─────────────┐
│ Face Verify │
└──────┬──────┘
       │
       ├─► No Face Detected ──► Show error, retry
       │
       ├─► Multiple Faces ────► Show error, retry
       │
       ├─► Poor Lighting ─────► Suggest better lighting
       │
       ├─► Face Mismatch ─────► Show confidence score, retry
       │
       ├─► Network Error ─────► Retry with backoff
       │
       └─► Success ───────────► Proceed to vote
```

---

## Technology Stack

### Frontend
```
React 18.2
├── Vite (Build tool)
├── React Router (Routing)
├── Axios (HTTP client)
├── react-webcam (NEW - Camera access)
├── Framer Motion (Animations)
├── Lucide React (Icons)
└── React Toastify (Notifications)
```

### Backend
```
Node.js + Express
├── Mongoose (MongoDB ODM)
├── JWT (Authentication)
├── bcryptjs (Password hashing)
├── axios (NEW - HTTP to Python API)
├── express-validator
└── PDFKit (Reports)
```

### Face Recognition
```
Python 3.8+
├── Flask (Web framework)
├── face_recognition (NEW - dlib-based)
├── Pillow (Image processing)
├── NumPy (Math operations)
└── Flask-CORS (Cross-origin)
```

---

## Deployment Architecture

### Development
```
localhost:3000 (Frontend)
       ↓
localhost:5000 (Backend)
       ↓
localhost:5001 (Face API)
```

### Production
```
https://frontend.com (HTTPS)
       ↓
https://backend-api.com (HTTPS)
       ↓
https://face-api.com (HTTPS, internal)
```

---

## Performance Optimization

### Image Processing Pipeline

```
Camera Capture (1280x720)
       ↓
Resize to 640x480
       ↓
Convert to RGB
       ↓
Base64 Encode
       ↓
Send to Backend
       ↓
Forward to Python API
       ↓
Face Detection (~50ms)
       ↓
Face Encoding (~100ms)
       ↓
Comparison (~10ms)
       ↓
Return Result
Total: ~200ms
```

---

## Monitoring Points

### Key Metrics to Track

1. **Response Times**
   - Face encoding generation: <200ms
   - Face verification: <250ms
   - Total auth flow: <2s

2. **Success Rates**
   - First-attempt success: >90%
   - Overall success: >97%
   - False acceptance: <0.1%

3. **System Health**
   - Python API uptime: >99.9%
   - Backend availability: >99.9%
   - Database response: <50ms

---

## Scalability Considerations

### Horizontal Scaling

```
Load Balancer
    ↓
┌───────────────┐
│ Backend 1     │
│ Backend 2     │
│ Backend N     │
└───────┬───────┘
        ↓
┌───────────────┐
│ Face API 1    │
│ Face API 2    │
│ Face API N    │
└───────┬───────┘
        ↓
   MongoDB Cluster
```

### Caching Strategy

```
Redis Cache (Optional)
├── Face encodings (temporary)
├── Session data
└── Rate limiting counters
```

---

This architecture ensures:
- High security with multiple layers
- Fast response times (<200ms for face verification)
- Scalable design for high concurrency
- Premium user experience
- Reliable and maintainable system
