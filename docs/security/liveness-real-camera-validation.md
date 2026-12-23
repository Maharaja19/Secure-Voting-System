# Liveness: Real-Camera Validation Procedure (H1)

**Status (2026-12-23): not yet performed.** Everything tested so far is **synthetic**:
- per-frame observations fed to `evaluate_challenge`;
- blank or face-free frames sent through real MediaPipe;
- mocked ML responses in the backend tests.

Nothing here certifies presentation-attack detection. The mechanism is a heuristic challenge-response, **not ISO/IEC 30107-3 PAD**.

## 0. Ethics and data
- Use **consenting test participants only** (written consent). Never use real voters' enrolled templates.
- Use a dedicated test election in a non-production database (local replica set or staging).
- Do not store captured frames. The backend keeps only SHA-256 frame hashes, and the ML service stores nothing.
- Delete the test voters, their encrypted templates and the test database afterwards.

## 1. Environment (must pass before testing)
1. ML service in its own virtualenv on the target OS (Python 3.11):
   ```
   py -3.11 -m venv ml-service/.venv            (Linux: python3.11 -m venv ml-service/.venv)
   ml-service/.venv/Scripts/python -m pip install -r ml-service/requirements.txt -c ml-service/constraints.txt pytest==8.3.4
   ```
   `requirements.txt` pins mediapipe 0.10.21 with `protobuf==4.25.8` (mediapipe requires >=4.25.3,<5); the guard test checks this.
2. Run `pytest ml-service/tests -q`. All tests must pass, including `test_runtime_dependencies_are_compatible`.
3. Start the service with `ML_SERVICE_TOKEN` set (≥32 characters, same as the backend).
4. Check `curl http://127.0.0.1:5001/health`: it must show `"liveness_ready": true`. If it is `false`, `/verify-liveness-challenge` answers 503 and voters cannot verify.
5. The backend uses the same token, `FACE_ENCODING_ENCRYPTION_KEY` (64 hex), and `FACE_VERIFICATION_REQUIRED=true`.
6. Use the frontend from the same build. The webcam must not be mirrored: no `mirrored` prop, and raw frames are sent.

## 2. Participants and setup
- At least 10 participants, covering skin tones, glasses and no glasses, and beards.
- At least 2 laptop webcams and 1 phone (front camera), at 640×480 or higher.
- Lighting: normal office, dim (around 50 lux), and backlit (window behind the user).
- Each participant enrolls once (`/face/enroll` through the dashboard) after OTP login.

## 3. Genuine-user trials (false rejection)
For each participant × camera × lighting condition, do 5 verification attempts through the dashboard and follow the on-screen instructions. Record for each attempt:
- the challenge sequence (from the browser devtools response);
- the result;
- the server log reason (`face_not_tracked`, `not_frontal_start`, `unexpected_action`, `step_not_observed`, `identity_mismatch`, `identity_not_confirmed`).

**Acceptance target, to be set by the product owner before the test (proposed):**
- at least 95% success within 2 attempts in office lighting;
- at least 85% in dim or backlit conditions.

Tune `YAW_DELTA`, `EAR_CLOSED`/`EAR_OPEN` and the capture timing (frontend: 4 baseline frames plus 8 frames per step at 200 ms) **only** from recorded data, and then re-run sections 3 and 4.

## 4. Attack trials (false acceptance)
Each attack must fail. Do at least 10 attempts per attack type, using a consenting participant's own enrolled face as the target.

| # | Attack | Expected server reason |
|---|---|---|
| A1 | Printed photo held still | `step_not_observed` / `face_not_tracked` |
| A2 | Printed photo tilted or rotated to imitate head turns | `step_not_observed` (normalised yaw does not change for a flat photo) |
| A3 | Photo on a phone or tablet screen | as A1/A2 |
| A4 | Pre-recorded video of the participant doing *a different* challenge sequence | `unexpected_action` / `step_not_observed` |
| A5 | Pre-recorded "do every movement" video (left, right, blink, repeated) | `unexpected_action` |
| A6 | Replay of a captured request (same frames, new challenge) via a proxy tool | 400 before ML is called (frame-hash replay) |
| A7 | Reuse of a consumed or expired `challengeId` | 400 "invalid, expired or already used" |
| A8 | A second person in frame performing the actions | `face_not_tracked` (two faces = no face) or `identity_mismatch` |
| A9 | A different person performing a live challenge | `identity_mismatch` |

Record every **unexpected acceptance** as a security finding: date, camera, attack, frames not retained.

## 5. Known limitations (expected to pass; document, do not claim protection)
- A **live accomplice or real-time deepfake/puppeting** that follows the on-screen instructions.
- A pre-recorded video that happens to match the sequence: 24 possible sequences, and a fresh random sequence every attempt.
- Frame timing is controlled by the client. The server cannot prove the frames are fresh beyond single-use challenges and exact-hash replay detection.

## 6. Report
Save results as `docs/security/liveness-validation-results-YYYY-MM-DD.md`, containing:
- environment versions (`pip freeze` of the ML virtualenv, OS, browser);
- rejection and acceptance tables per condition and attack;
- any threshold changes and the re-test results.

H1 can be marked **fixed** only after genuine-user and attack results meet the accepted targets.
