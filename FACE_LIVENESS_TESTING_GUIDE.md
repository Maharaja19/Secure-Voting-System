# Face Liveness Detection Testing Guide

## Overview
This guide provides instructions for testing the face recognition system with liveness detection using real webcam input.

## Prerequisites

1. **Start the ML Service**
```bash
cd ml-service
pip install -r requirements.txt
python face_api.py
```

2. **Start the Backend Service**
```bash
cd backend
npm start
```

3. **Start the Frontend**
```bash
cd frontend
npm start
```

## Manual Testing Procedure

### 1. Basic Face Verification Test

**Objective**: Test basic face matching without liveness detection

**Steps**:
1. Navigate to the face verification page
2. Position your face within the guide oval
3. Ensure good lighting
4. Click "Verify Face"
5. Verify the confidence score is returned

**Expected Results**:
- Face is detected
- Encoding is generated
- Similarity score is calculated
- Verification succeeds for registered face

### 2. Liveness Detection Test (Blink)

**Objective**: Test blink detection functionality

**Steps**:
1. Navigate to face verification page
2. Position face in guide
3. When prompted, blink naturally 1-2 times
4. Wait for verification to complete

**Expected Results**:
- Blink is detected (EAR drops below threshold)
- Liveness score includes blink detection
- Verification succeeds with live face

**Anti-Test** (Should Fail):
- Hold a photo of yourself to the camera
- Verification should fail due to no blink detected

### 3. Head Movement Test

**Objective**: Test head movement detection

**Steps**:
1. Navigate to enhanced verification page
2. Start webcam stream
3. Follow on-screen prompts:
   - Turn head left
   - Turn head right
   - Look up
   - Look down
4. Complete all required movements

**Expected Results**:
- Each movement is detected and tracked
- Required movements are marked as complete
- Verification succeeds when all movements completed

### 4. Anti-Spoofing Test

**Objective**: Test resistance to spoofing attacks

**Test Cases**:

#### Photo Attack Test
1. Print a photo of a registered user
2. Hold photo in front of camera
3. Attempt verification

**Expected**: Verification fails (no motion, no blink, static image)

#### Screen Replay Test
1. Display a video of a registered user on another screen
2. Point camera at the screen
3. Attempt verification

**Expected**: Verification fails (blue tint detected, low detail)

#### Mask Test
1. Use a realistic mask or 3D print
2. Attempt verification

**Expected**: Verification fails (biometric mismatch)

### 5. Motion Detection Test

**Objective**: Verify motion detection between frames

**Steps**:
1. Start enhanced verification
2. Hold camera perfectly still
3. Then move camera slightly
4. Observe motion scores

**Expected Results**:
- Static frames show low motion
- Movement shows higher motion scores
- Motion contributes to liveness score

## Automated Testing

### Unit Tests
Run unit tests for liveness detection module:
```bash
cd ml-service
python -m pytest tests/test_liveness_detection.py -v
```

### Integration Tests
Run integration tests for backend:
```bash
cd backend
npm test -- face-liveness-integration.test.js
```

## Performance Metrics

### Expected Performance
- **Face Detection**: < 500ms
- **Face Encoding**: < 1000ms
- **Blink Detection**: < 200ms per frame
- **Head Movement**: < 300ms per frame
- **Complete Verification**: < 3000ms

### Monitor During Testing
- Processing time per frame
- Memory usage
- CPU utilization
- Network latency (for API calls)

## Test Scenarios

### Scenario 1: Normal User Flow
```
Login → OTP Verification → Face Verification → Vote
```
**Success Criteria**: All steps complete successfully

### Scenario 2: No Face Encoding
```
Login → OTP Verification → Face Verification → Error
```
**Expected Error**: "Face encoding not registered"

### Scenario 3: Face Mismatch
```
Login → OTP Verification → Face Verification (wrong person) → Error
```
**Expected Error**: "Face does not match"

### Scenario 4: Liveness Failure
```
Login → OTP Verification → Face Verification (photo) → Error
```
**Expected Error**: "Liveness check failed"

### Scenario 5: Session Expiry
```
Face Verify → Wait 30+ minutes → Try to Vote → Error
```
**Expected Error**: "Face verification session expired"

## Security Verification

### Check FACE_VERIFICATION_REQUIRED Enforcement

**Test 1**: Student without face encoding when FACE_VERIFICATION_REQUIRED=true
```bash
FACE_VERIFICATION_REQUIRED=true npm start
```
- Try to vote without face encoding
- **Expected**: 403 Forbidden with error message

**Test 2**: Student without face verification when FACE_VERIFICATION_REQUIRED=true
- Try to vote without completing face verification
- **Expected**: 403 Forbidden with error message

**Test 3**: Student with valid face verification when FACE_VERIFICATION_REQUIRED=true
- Complete face verification
- Try to vote
- **Expected**: Success

## Debugging Tips

### Face Not Detected
- Check lighting conditions
- Ensure face is within frame
- Verify camera is working
- Check ML service logs

### Liveness Detection Fails
- Ensure you're blinking naturally
- Check that movement is sufficient
- Verify no reflections on screen
- Check for spoofing detection false positives

### Verification Slow
- Reduce image resolution
- Check network latency
- Monitor ML service performance
- Consider using enhanced endpoint with proper frame sequence

## Test Results Template

```markdown
## Test Results - [Date]

### Environment
- ML Service: [Running/Not Running]
- Backend: [Running/Not Running]
- Frontend: [Running/Not Running]
- FACE_VERIFICATION_REQUIRED: [true/false]

### Test Cases
| Test Case | Status | Notes |
|-----------|--------|-------|
| Basic Verification | [Pass/Fail] | [Details] |
| Blink Detection | [Pass/Fail] | [Details] |
| Head Movement | [Pass/Fail] | [Details] |
| Photo Attack | [Pass/Fail] | [Details] |
| Screen Replay | [Pass/Fail] | [Details] |
| Motion Detection | [Pass/Fail] | [Details] |
| Security Enforcement | [Pass/Fail] | [Details] |

### Performance Metrics
- Average Face Detection: [ms]
- Average Verification: [ms]
- Memory Usage: [MB]
- CPU Usage: [%]

### Issues Found
1. [Issue description]
2. [Issue description]

### Recommendations
1. [Recommendation]
2. [Recommendation]
```

## Continuous Testing

### Automated Regression Tests
Set up CI/CD pipeline to run:
1. Unit tests on every commit
2. Integration tests on every PR
3. Manual webcam tests before release

### Monitoring in Production
- Track verification success rates
- Monitor liveness detection scores
- Alert on spoofing detection spikes
- Log verification failures for analysis

## Troubleshooting Common Issues

### Issue: "Face recognition service unavailable"
**Solution**: Ensure ML service is running on port 5001

### Issue: "No face detected"
**Solution**: Improve lighting, adjust camera position

### Issue: "Liveness check failed" for real person
**Solution**: Adjust thresholds in liveness_detection.py
- EAR_THRESHOLD (default: 0.25)
- MOTION_THRESHOLD (default: 5.0)
- LIVENESS_SCORE_THRESHOLD (default: 0.7)

### Issue: High false positive rate
**Solution**: Collect more training data, fine-tune thresholds

## Security Checklist

Before going to production, verify:

- [ ] FACE_VERIFICATION_REQUIRED is enforced correctly
- [ ] Students without face encoding cannot vote
- [ ] Students without face verification cannot vote
- [ ] Photo attacks are detected and blocked
- [ ] Screen replay attacks are detected and blocked
- [ ] Face verification sessions expire correctly
- [ ] Liveness detection is enabled by default
- [ ] All verification attempts are logged
- [ ] Rate limiting is in place
- [ ] Failed verification attempts are tracked
