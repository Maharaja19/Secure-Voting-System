# Face Security Report

## Objective

Harden the full face verification pipeline so that embeddings, verification results, and spoofing events are handled as security-sensitive data.

## Current Security Posture

The current system already has some security controls:

- face encodings are encrypted in the `Student` model pre-save hook
- face verification sessions expire through `faceVerificationExpiry`
- the backend fails closed when verification is required but missing
- the backend uses JWT-protected routes for face operations

## Required Security Controls

### 1. Encrypt Embeddings Before Storage

The current `Student.faceEncoding` field should remain encrypted at rest.

Recommended additions:

- authenticated encryption for the embedding payload
- key versioning and rotation support
- separate storage for algorithm metadata and ciphertext

### 2. Add Verification Expiry

The existing expiry concept should be formalized as a short-lived verification token or session record.

Recommended policy:

- verification expires after a configurable window
- expiry resets on successful re-verification
- expired sessions must be invalidated before voting

### 3. Add Verification Audit Logs

Record every successful and failed face verification attempt.

Suggested audit fields:

- student ID
- election ID
- timestamp
- model version
- verification score
- threshold used
- liveness result
- final decision

### 4. Add Spoofing Detection Logs

Spoofing attempts should be logged separately from ordinary verification failures.

Suggested spoofing log fields:

- session ID
- spoofing signals triggered
- prompt issued
- frame sequence length
- risk score
- reason for rejection

### 5. Add Confidence Thresholds

Use explicit confidence thresholds for both identity and liveness.

Recommended policy:

- identity score must exceed the calibrated threshold
- liveness score must exceed a separate threshold
- spoof risk must remain below a reject threshold

## Current Code Observations

Relevant security-sensitive code paths exist in:

- `backend/models/Student.js`
- `backend/controllers/faceController.js`
- `backend/controllers/electionController.js`
- `ml-service/face_api.py`

Notable behavior:

- `StudentSchema.pre('save')` encrypts `faceEncoding`
- `StudentSchema.post('init')` decrypts it for application use
- the election vote flow checks `faceVerified` and `faceVerificationExpiry`
- the ML service returns confidence, distance, liveness data, and processing time

## Recommended Data Model Additions

- `faceEmbeddingVersion`
- `faceEmbeddingAlgorithm`
- `faceEmbeddingKeyId`
- `faceVerificationScore`
- `faceLivenessScore`
- `faceSpoofRiskScore`
- `faceVerificationAttempts`
- `lastFaceVerificationAt`

## Testing And Performance Targets

### Testing Coverage

Use the following test layers:

- unit tests for embedding handling, thresholding, and state transitions
- integration tests for backend-to-ML-service calls
- end-to-end tests for enrollment, verification, expiry, and voting gating

### Core Scenarios To Test

- enrollment success
- verification success
- verification failure
- liveness challenge failure
- spoofing attempt rejection
- verification expiry handling

### Performance Metrics To Measure

- enrollment latency
- verification latency
- memory usage
- CPU usage

### Practical Optimization Targets

- keep the fast-path verification response low enough for interactive use
- avoid unnecessary frame copies during preprocessing
- cache model initialization where safe
- prefer ONNX Runtime execution providers appropriate for the deployment host

## Acceptance Criteria

- embeddings are encrypted before persistence
- verification has a defined expiry window
- audit and spoofing events are recorded
- identity, liveness, and spoof thresholds are independently configured
- the system remains backward compatible during migration
