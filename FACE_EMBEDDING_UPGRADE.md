# Face Embedding Upgrade

## Objective

Replace the current `face_recognition.face_encodings()` pipeline with a production-grade InsightFace embedding flow while keeping the existing voting workflow operational during migration.

## Current State

The current Python service in `ml-service/face_api.py`:

- detects a face using `face_recognition.face_locations()`
- generates a 128-D embedding using `face_recognition.face_encodings()`
- compares embeddings with Euclidean distance
- uses a hardcoded threshold of `0.6`

The backend stores the resulting value in `Student.faceEncoding` and encrypts it at the model layer.

## Target Stack

- `InsightFace` for face detection, alignment, and embedding extraction
- `MediaPipe Face Mesh` for liveness and challenge tracking
- `ONNX Runtime` for inference
- `OpenCV` for image normalization and frame processing

## Proposed Embedding Pipeline

1. Decode the base64 image.
2. Normalize orientation, resize, and convert to RGB.
3. Detect the face using `InsightFace FaceAnalysis`.
4. Align the face using detected landmarks.
5. Extract a 512-D embedding.
6. Normalize the vector to unit length.
7. Encrypt the embedding before storage.
8. Store metadata describing the model version and encoding schema.

## Matching Strategy

Use cosine similarity for the new embedding space.

Recommended comparison flow:

- normalize both embeddings
- compute cosine similarity
- apply a model-specific threshold that is calibrated on the system's own enrollment and verification data
- keep the threshold configurable per deployment environment

## Backward Compatibility Strategy

Backward compatibility is possible if the system supports both formats during the transition.

### Option A: Dual-Read, Dual-Write

At enrollment time, store both:

- legacy 128-D `face_recognition` encoding
- new 512-D InsightFace embedding

At verification time:

- prefer the 512-D embedding when present
- fall back to the 128-D embedding for older records
- re-enroll or re-embed the user after the next successful verification

### Option B: Versioned Embedding Record

Store a single structured payload with:

- `algorithm`: `face_recognition` or `insightface`
- `version`: model/version identifier
- `embedding`: encrypted vector payload
- `dimensionality`: 128 or 512
- `createdAt` and `updatedAt`

This is cleaner long term and avoids implicit schema branching.

## Storage Recommendations

Face embeddings should not be stored as raw plaintext arrays.

Recommended storage design:

- encrypt embeddings using authenticated encryption such as AES-GCM
- store the IV, ciphertext, and authentication tag separately
- include a key identifier for rotation support
- keep a small non-sensitive fingerprint or hash only if needed for deduplication

## Migration Plan

1. Introduce InsightFace inference behind a feature flag.
2. Add a versioned embedding schema.
3. Support reading legacy encodings and new encodings side by side.
4. Re-enroll users opportunistically after successful verification.
5. Backfill embeddings for active students in a controlled batch job.
6. Retire the `face_recognition` fallback after cutover is complete.

## Expected Improvements

- better identity separation than the current 128-D pipeline
- improved robustness under pose variation and lighting changes
- better compatibility with deployment on ONNX Runtime
- easier model versioning and calibration

## Acceptance Criteria

- 512-D embeddings are generated for new enrollments
- legacy records can still be verified during migration
- encrypted storage is preserved
- verification latency remains within an acceptable production budget
- model version is included in every verification decision
