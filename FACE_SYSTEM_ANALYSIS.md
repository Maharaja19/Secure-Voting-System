# Face System Analysis

## Scope

This document analyzes the current face verification stack used by the Secure Campus Voting System. The implementation is split between the Python ML service in `ml-service/` and the Node.js API proxy in `backend/`.

## Current Architecture

### Python ML Service

Primary service file:

- `ml-service/face_api.py`

Supporting liveness module:

- `ml-service/liveness_detection.py`

The service currently uses:

- `face_recognition` for face detection and 128-D encoding generation
- `NumPy` for vector comparison
- `MediaPipe Face Mesh` for basic liveness checks
- `OpenCV` for frame conversion and simple motion analysis

### Node.js Backend Proxy

Relevant backend entry points:

- `backend/routes/faceRoutes.js`
- `backend/controllers/faceController.js`
- `backend/models/Voter.js`

The backend is responsible for:

- authenticating the caller
- fetching the stored voter encoding
- proxying the image or frame payload to the Python ML service
- persisting face verification status and expiry metadata

## Face-Related Endpoints

### Python Service Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check and liveness flag |
| `POST` | `/encode-face` | Generate a face encoding from a base64 image |
| `POST` | `/verify-face` | Compare one image against a stored encoding |
| `POST` | `/verify-face-with-liveness` | Compare a frame sequence and run liveness checks |
| `POST` | `/liveness-check` | Standalone liveness assessment for a frame sequence |

### Node.js Backend Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/face/verify` | Voter face verification after OTP/auth checks |
| `POST` | `/api/face/verify-with-liveness` | Voter verification using multiple frames |
| `POST` | `/api/face/upload` | Election Commissioner enrollment path for registering a voter face |
| `GET` | `/api/face/status` | Returns whether face verification is active and valid |
| `POST` | `/api/face/generate-encoding` | Helper endpoint that returns an encoding for an uploaded image |

## Existing Enrollment Flow

The enrollment path is currently driven by the commissioner-facing upload endpoint.

1. Election Commissioner submits a voter ID and image through `/api/face/upload`.
2. The backend verifies that the voter exists.
3. The backend calls `POST /encode-face` on the Python service.
4. The Python service decodes the base64 image, resizes it, detects a single face, and extracts a 128-D embedding using `face_recognition.face_encodings()`.
5. The backend stores the returned array in `Voter.faceEncoding`.
6. The voter model encrypts the value in a pre-save hook before persistence.
7. The backend records `faceRegisteredAt` when the upload succeeds.

Observed storage behavior in `backend/models/Voter.js`:

- `faceEncoding` is stored as a mixed field and can contain either an array or encrypted payload
- `faceEncodingEncrypted` marks whether the value is encrypted
- the model decrypts the value on document init if it was stored encrypted

## Existing Verification Flow

### Single-Image Verification

1. Voter authenticates through the normal backend flow.
2. The backend checks that face verification is required and that the voter has a stored encoding.
3. The backend calls `POST /verify-face` on the Python service.
4. The Python service decodes the submitted image and extracts a 128-D embedding.
5. The service computes Euclidean distance against the stored embedding.
6. If the distance is within the hardcoded threshold, the face is marked verified.
7. If liveness is required, the service also runs blink, head movement, motion, and spoofing checks.
8. On success, the backend sets `faceVerified = true` and adds `faceVerificationExpiry`.

### Multi-Frame Verification

1. The backend submits `capturedFrames` to `POST /verify-face-with-liveness`.
2. The Python service requires at least 5 frames.
3. A frame sequence is processed by `process_frame_sequence()`.
4. The middle frame is used for face comparison.
5. The final decision is `faceVerified && livenessVerified`.

### Voting Gating

The election controller enforces face verification at vote time when `FACE_VERIFICATION_REQUIRED=true`.

The controller rejects voting if:

- the voter has no registered face encoding
- the voter has not completed face verification
- the verification session has expired

## Limitations Of `face_recognition`

The current implementation is functional but not production-grade for high-assurance identity verification.

### Technical Limitations

- `face_recognition` produces 128-D embeddings, which are less expressive than modern deep face models.
- The implementation relies on Euclidean distance with a fixed threshold rather than calibrated score normalization.
- The model does not provide strong built-in anti-spoofing or presentation attack detection.
- It is not designed around a challenge-response workflow.
- It assumes a single visible face and fails on multiple faces.
- Performance is CPU-heavy and depends on dlib installation.

### Operational Limitations

- dlib installation is fragile on Windows and often requires native build tooling.
- The service stores and transmits raw face images over HTTP between backend and ML service.
- The matching threshold is hardcoded in the Python service.
- There is no model versioning for encodings.
- There is no explicit audit log for each verification decision in the ML service.

### Security Limitations

- The face pipeline currently trusts the image payload and the embedding payload separately.
- Liveness checks are heuristic and not fully challenge-driven.
- The code does not bind verification to a session nonce or a short-lived anti-replay token.

## Key Findings

- The backend already treats face verification as a gating step for voting.
- The current ML service is responsible for both encoding generation and verification decisions.
- Storage is already partially encrypted at the model layer, but the embedding format is still legacy and unversioned.
- The current liveness path is useful, but it is not yet a production-grade anti-spoofing system.

## Recommended Upgrade Direction

- Replace `face_recognition` with `InsightFace FaceAnalysis` running on `ONNX Runtime`.
- Move to 512-D embeddings with calibrated cosine similarity.
- Add a versioned embedding schema and dual-read compatibility.
- Replace heuristic-only liveness with explicit challenge-response verification.
- Add audit logging, spoofing telemetry, and short-lived verification expiry tokens.
