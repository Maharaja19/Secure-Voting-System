# Quick Start Guide - Face Recognition Voting System

## Prerequisites Check

Before starting, ensure you have:
- Node.js 16+ installed
- Python 3.8+ installed
- MongoDB connection configured
- Camera available on your device

---

## Step-by-Step Startup (Windows)

### Terminal 1: Start Face Recognition Service

```powershell
cd C:\Users\mmaha\Projects\Voting-System\ml-service
.\start.ps1
```

**Wait for:** `Face Recognition API on port 5001` message

### Terminal 2: Start Backend Server

```powershell
cd C:\Users\mmaha\Projects\Voting-System\backend
npm start
```

**Wait for:** `Server running on port 5000` message

### Terminal 3: Start Frontend

```powershell
cd C:\Users\mmaha\Projects\Voting-System\frontend
npm start
```

**Wait for:** Browser opens automatically at `http://localhost:3000` (development) or `https://d3uiapcq065by7.cloudfront.net` (production)

---

## Step-by-Step Startup (Linux/macOS)

### Terminal 1: Start Face Recognition Service

```bash
cd /path/to/Voting-System/ml-service
chmod +x start.sh
./start.sh
```

**Wait for:** `Face Recognition API on port 5001` message

### Terminal 2: Start Backend Server

```bash
cd /path/to/Voting-System/backend
npm start
```

**Wait for:** `Server running on port 5000` message

### Terminal 3: Start Frontend

```bash
cd /path/to/Voting-System/frontend
npm start
```

**Wait for:** Browser opens automatically at `http://localhost:3000` (development) or `https://d3uiapcq065by7.cloudfront.net` (production)

---

## Verify Everything is Running

You should see:

1. **Terminal 1** (Python): 
   ```
   * Running on http://0.0.0.0:5001
   ```

2. **Terminal 2** (Node.js):
   ```
   Server running on port 5000
   PDF auto-generation scheduler started
   Results email scheduler started
   ```

3. **Terminal 3** (React):
   ```
   VITE v5.x.x ready in xxx ms
   ➜  Local:   http://localhost:3000/ (development) or https://d3uiapcq065by7.cloudfront.net (production)
   ```

4. **Browser**: Opens to the voting system landing page

---

## Test the Complete Flow

### As Election Commissioner:

1. Navigate to `/login/commissioner`
2. Login with commissioner credentials
3. Create an election or use existing one
4. Go to Voter Management
5. Upload voter photos (Excel or manual)
6. Verify voters have face encodings

### As Voter:

1. Navigate to `/login/voter`
2. Enter college email and referral code
3. Receive OTP via email
4. After OTP verification, you'll be redirected to Face Verification
5. Allow camera access
6. Position face in the oval guide
7. Click "Verify Face"
8. Upon success, proceed to vote

---

## Environment Configuration

Make sure `backend/.env` has:

```env
PORT=5000
NODE_ENV=development

# Face Recognition
FACE_RECOGNITION_API_URL=http://localhost:5001 (development) or http://localhost:5001 (production - ML service on same server)
FACE_VERIFICATION_REQUIRED=true
FACE_VERIFICATION_EXPIRY_MINUTES=30
```

---

## Common Issues & Solutions

### Issue 1: Port Already in Use

**Error:** `Port 5000 is already in use` or `Port 5001 is already in use`

**Solution:**
```powershell
# Windows - Find and kill process
netstat -ano | findstr :5000
taskkill /PID <PID_NUMBER> /F

# Linux/macOS
lsof -ti:5000 | xargs kill -9
```

### Issue 2: Python Dependencies Fail

**Error:** `Failed building wheel for dlib`

**Solution (Windows):**
1. Install Visual C++ Build Tools
2. Download from: https://visualstudio.microsoft.com/visual-cpp-build-tools/
3. Install "Desktop development with C++" workload
4. Retry: `pip install -r requirements.txt`

**Solution (macOS):**
```bash
brew install cmake boost
pip install -r requirements.txt
```

**Solution (Linux):**
```bash
sudo apt-get install build-essential cmake libopenblas-dev
pip install -r requirements.txt
```

### Issue 3: Camera Not Accessible

**Error:** `Camera access denied` or black screen

**Solutions:**
1. Grant camera permissions in browser settings
2. Ensure HTTPS is used (for production)
3. Try a different browser (Chrome recommended)
4. Check if another app is using the camera

### Issue 4: Face Verification Fails

**Error:** `No face detected` or `Multiple faces detected`

**Solutions:**
1. Ensure good lighting on your face
2. Look directly at the camera
3. Remove glasses or face coverings
4. Keep a neutral expression
5. Position face within the oval guide

### Issue 5: Connection Refused

**Error:** `ECONNREFUSED` when verifying face

**Solution:**
1. Check if Python service is running
2. Verify `FACE_RECOGNITION_API_URL` in `.env`
3. Test health endpoint: `curl http://localhost:5001/health` (development) or `curl https://d3uiapcq065by7.cloudfront.net/ml/health` (production)
4. Restart Python service

---

## Development Tips

### Hot Reload

- **Frontend**: Automatically reloads on code changes (Vite HMR)
- **Backend**: Use `npm run dev` for auto-reload with nodemon
- **Python**: Add `FLASK_DEBUG=true` for auto-reload

### Testing Individual Components

**Test Python Service:**
```bash
curl http://localhost:5001/health (development) or curl https://d3uiapcq065by7.cloudfront.net/ml/health (production)
```

**Test Backend:**
```bash
curl http://localhost:5000/api/election/votes (development) or curl https://d3uiapcq065by7.cloudfront.net/api/election/votes (production)
```

**Test Frontend:**
Open browser console at `http://localhost:3000` (development) or `https://d3uiapcq065by7.cloudfront.net` (production)

### Viewing Logs

**Python Service:** Logs appear in Terminal 1
**Backend:** Logs appear in Terminal 2
**Frontend:** Check browser DevTools Console

---

## Stopping the System

To stop all services:

1. **Frontend**: Press `Ctrl+C` in Terminal 3
2. **Backend**: Press `Ctrl+C` in Terminal 2
3. **Python Service**: Press `Ctrl+C` in Terminal 1

---

## Next Steps After Setup

1. Verify all three services are running
2. Test commissioner login
3. Test voter login with OTP
4. Test face verification with camera
5. Test complete voting flow
6. Test edge cases (already voted, session expiry)

---

## Production Deployment

For production deployment:

1. Enable HTTPS for all services
2. Set `NODE_ENV=production`
3. Use production database
4. Configure proper CORS origins
5. Set up monitoring and logging
6. Enable rate limiting
7. Configure SSL certificates

See `FACE_RECOGNITION_SETUP.md` for detailed deployment guide.

---

## Support

If you encounter issues:

1. Check all terminals for error messages
2. Verify environment variables are set correctly
3. Review logs in each terminal
4. Consult `FACE_RECOGNITION_SETUP.md` for troubleshooting
5. Test each service independently

---

## Success Indicators

You know everything is working when:

- All three terminals show "running" messages
- Frontend loads at `http://localhost:3000` (development) or `https://d3uiapcq065by7.cloudfront.net` (production)
- You can login as commissioner
- You can login as voter and receive OTP
- Face verification page opens after OTP
- Camera feed appears in face verification
- Face verification succeeds
- You can cast votes successfully

---

**Happy Voting!**
