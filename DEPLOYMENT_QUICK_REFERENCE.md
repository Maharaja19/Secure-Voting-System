# DEPLOYMENT QUICK REFERENCE GUIDE

**For**: Development/DevOps Team  
**Purpose**: Quick lookup for deployment configuration  
**Status**: Extracted from comprehensive audit report  

---

## 🚀 SERVICE OVERVIEW

| Service | Tech Stack | Deployment Target | Port | Role |
|---------|-----------|-------------------|------|------|
| Frontend | React 18 + Vite | Vercel | 3000 (dev) → 80/443 (prod) | Web UI |
| Backend | Express.js + Node.js | Render | 5000 (dev) → dynamic (prod) | REST API |
| ML Service | Flask + Python | Render | 5001 (dev) → dynamic (prod) | Face Recognition |
| Database | MongoDB Atlas | Cloud (AWS) | - | Data Store |
| Cache | Redis | Optional | 6379 | Session/Cache |

---

## 🔴 CRITICAL FIXES REQUIRED

### 1. Frontend API URL
**File**: `frontend/.env`  
**Fix**: 
```env
# BEFORE
VITE_API_URL=http://localhost:5000

# AFTER (Vercel production)
VITE_API_URL=https://voting-backend.onrender.com
```
**Impact**: Without this, frontend can't reach API in production  
**Status**: BLOCKING

### 2. Backend CLIENT_URL
**File**: `backend/.env`  
**Fix**:
```env
# BEFORE
CLIENT_URL=http://localhost:3000

# AFTER
CLIENT_URL=https://voting-system.vercel.app
```
**Impact**: OAuth redirects and CORS will fail  
**Status**: BLOCKING

### 3. Google OAuth Callback
**File**: `backend/.env`  
**Fix**:
```env
# BEFORE
GOOGLE_CALLBACK_URL=http://localhost:5000/api/auth/google/callback

# AFTER
GOOGLE_CALLBACK_URL=https://voting-backend.onrender.com/api/auth/google/callback
```
**Also Update**: Google Cloud Console OAuth settings  
**Status**: BLOCKING

### 4. Face API URL
**File**: `backend/.env`  
**Fix**:
```env
# BEFORE
FACE_RECOGNITION_API_URL=http://localhost:5001

# AFTER
FACE_RECOGNITION_API_URL=https://voting-ml.onrender.com
```
**Status**: BLOCKING

### 5. File Storage
**Problem**: Local uploads/reports directories lost on Render restart  
**Fix**: Migrate to S3 (AWS, Google Cloud Storage, or Azure Blob)  
**Status**: BLOCKING  
**Estimated Effort**: 6-8 hours

### 6. MongoDB Atlas Network Access
**Problem**: Render can't connect to MongoDB  
**Fix**: Add Render IPs to MongoDB Atlas > Network Access  
**Steps**:
1. Login to MongoDB Atlas console
2. Go to Network Access → IP Whitelist
3. Add `0.0.0.0/0` (for dev) or Render's specific IPs (for prod)
4. Test connection
**Status**: BLOCKING

### 7. ML Service Procfile
**File**: `ml-service/Procfile` (create new)  
**Fix**:
```
web: gunicorn face_api:app --timeout 120 --bind 0.0.0.0:$PORT
```
**Status**: BLOCKING

---

## 🟡 HIGH PRIORITY FIXES

### 8. CORS Configuration
**Current**: Hardcoded to localhost  
**Fix**: Use environment-based validation  
**Location**: `backend/server.js` (line 81)

### 9. Environment Validation
**Add**: Startup check for required env vars  
**Create**: `backend/config/validateEnv.js`  
**Ensures**: No missing critical variables

### 10. ML Service Port Handling
**File**: `ml-service/face_api.py`  
**Add**:
```python
import os
if __name__ == '__main__':
    port = int(os.getenv('PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=False)
```

---

## 📋 ENVIRONMENT VARIABLES CHECKLIST

### Frontend (.env.production)
```env
VITE_API_URL=https://voting-backend.onrender.com
```

### Backend (.env)
```env
# Server
NODE_ENV=production
PORT=<Render sets automatically>

# URLs  
CLIENT_URL=https://voting-system.vercel.app
GOOGLE_CALLBACK_URL=https://voting-backend.onrender.com/api/auth/google/callback
FACE_RECOGNITION_API_URL=https://voting-ml.onrender.com

# Database
MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/voting

# OAuth
GOOGLE_CLIENT_ID=<from Google Cloud Console>
GOOGLE_CLIENT_SECRET=<from Google Cloud Console>

# Security (generate using: openssl rand -hex 32)
JWT_SECRET=<random 64 chars>
SESSION_SECRET=<random 64 chars>
FACE_ENCODING_ENCRYPTION_KEY=<base64 32 bytes>

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=<your-email@gmail.com>
EMAIL_PASS=<Gmail app password, not normal password>

# Features
REDIS_ENABLED=true|false
FACE_VERIFICATION_REQUIRED=true
FACE_VERIFICATION_EXPIRY_MINUTES=30
OTP_LENGTH=6
```

### ML Service (.env)
```env
FLASK_ENV=production
PORT=<Render sets automatically>
```

---

## 🔗 SERVICE CONNECTIONS

### Frontend → Backend
```
Development: http://localhost:5000/api
Production:  https://voting-backend.onrender.com/api
```

### Backend → ML Service
```
Development: http://localhost:5001
Production:  https://voting-ml.onrender.com
```

### Backend → MongoDB
```
Connection String: MONGO_URI env var
Status: Must whitelist Render IPs in MongoDB Atlas
```

### Backend → Email
```
Provider: Gmail SMTP
Host: smtp.gmail.com
Port: 587
Auth: Email + App Password (not regular password)
```

---

## 📊 DEPLOYMENT STATUS

### What's Ready ✅
- MongoDB Atlas (already cloud-based)
- Docker compatibility (Python dependencies)
- Express.js structure
- Authentication system
- API design
- Security headers

### What Needs Work 🔧
- Frontend env vars (1 line change)
- Backend env vars (8 critical URLs)
- File storage (S3 migration)
- ML service Procfile (1 file)
- MongoDB whitelist (console config)
- Email verification (testing)

### Build Times ⏱️
- Frontend build: ~1-2 min (Vercel)
- Backend: <1 min
- ML Service: 3-4 min (dlib compilation)

---

## 🚦 DEPLOYMENT WORKFLOW

### Step 1: Pre-Flight (30 min)
```bash
# Verify all env vars are set
# Test MongoDB connection
# Test email service
# Test Google OAuth settings
```

### Step 2: Deploy ML Service (10 min)
```bash
# In ml-service/
# Push to Render
# Verify: curl https://voting-ml.onrender.com/health
```

### Step 3: Deploy Backend (10 min)
```bash
# Set all backend env vars in Render
# Push to GitHub connected to Render
# Verify: curl https://voting-backend.onrender.com/health
```

### Step 4: Deploy Frontend (5 min)
```bash
# Update .env with backend URL
# Push to Vercel (auto-deploys)
# Verify: Open https://voting-system.vercel.app
```

### Step 5: Smoke Tests (15 min)
```
✓ Election Commissioner login with Google
✓ Create election
✓ Voter login with referral code
✓ Verify OTP
✓ Face verification
✓ Cast vote
✓ View results
```

---

## 🔐 SECURITY CHECKLIST

- [ ] All HTTPS enforced
- [ ] CORS configured for correct domain
- [ ] MongoDB whitelist configured
- [ ] Google OAuth domains updated
- [ ] Email credentials secured (app password, not regular)
- [ ] JWT_SECRET is truly random (64+ chars)
- [ ] SESSION_SECRET is different from JWT_SECRET
- [ ] No console.log of sensitive data
- [ ] Rate limiting enabled
- [ ] Account lockout working
- [ ] Audit logging enabled
- [ ] HSTS header present

---

## 🐛 COMMON ISSUES & FIXES

### Issue: "Cannot POST /api/election/create"
**Cause**: Frontend making requests to localhost:5000  
**Fix**: Update VITE_API_URL env var

### Issue: "Redirect URI mismatch" in Google OAuth
**Cause**: GOOGLE_CALLBACK_URL doesn't match Google Console  
**Fix**: 
1. Get actual backend URL from Render
2. Update backend .env
3. Update Google Cloud Console

### Issue: "CORS error from frontend"
**Cause**: CLIENT_URL env var doesn't match frontend domain  
**Fix**: Update backend CLIENT_URL env var

### Issue: "Cannot connect to face API"
**Cause**: FACE_RECOGNITION_API_URL wrong or ML service not running  
**Fix**: 
1. Verify ML service deployed and healthy
2. Check URL matches ML service URL
3. Verify network connectivity

### Issue: "File upload fails"
**Cause**: `/uploads` directory is ephemeral on Render  
**Fix**: Implement S3 storage migration

### Issue: "Cannot verify MongoDB connection"
**Cause**: Render IP not whitelisted in MongoDB Atlas  
**Fix**: Add Render IPs to Network Access in MongoDB Atlas console

### Issue: "Face images lost after restart"
**Cause**: Images stored locally, container restarted  
**Fix**: Implement cloud storage

---

## 📞 SUPPORT CONTACTS

- **Vercel Docs**: https://vercel.com/docs
- **Render Docs**: https://render.com/docs
- **MongoDB Atlas**: https://docs.atlas.mongodb.com
- **Google OAuth**: https://developers.google.com/identity/protocols/oauth2

---

## ✅ PRE-LAUNCH CHECKLIST

- [ ] All 7 critical fixes applied
- [ ] Environment variables set in all 3 services
- [ ] MongoDB Atlas whitelist configured
- [ ] Google OAuth console updated
- [ ] Email service tested
- [ ] All endpoints tested locally
- [ ] Smoke tests pass in staging
- [ ] Load test with expected user count
- [ ] Backup strategy documented
- [ ] Incident response plan ready
- [ ] Team trained on deployment
- [ ] Rollback plan documented

---

**Status**: Ready for deployment after fixes  
**Estimated Time to Fix**: 24-32 hours  
**Estimated Time to Deploy**: 1 hour  
**Total Timeline**: 2-3 days

