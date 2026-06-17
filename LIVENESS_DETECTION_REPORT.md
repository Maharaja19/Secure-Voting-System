# Liveness Detection Report

## Objective

Implement a stronger liveness workflow using `MediaPipe Face Mesh` that requires the user to complete randomized facial actions before verification succeeds.

## Current Implementation

The existing system already uses `MediaPipe Face Mesh` in `ml-service/liveness_detection.py` and applies the following signals:

- blink detection using eye aspect ratio
- head movement detection using landmark-based pose changes
- frame-to-frame motion detection
- screen spoofing heuristics based on color and high-frequency analysis

The Python API calls these checks from:

- `POST /verify-face`
- `POST /verify-face-with-liveness`
- `POST /liveness-check`

## Required Challenge-Response Design

The system should not only score liveness; it should actively challenge the user.

### Example Challenge Set

- blink twice
- turn left
- turn right
- look up
- look down

### Recommended Rule

Verification succeeds only after the random challenge sequence is completed within a session window.

## Proposed State Machine

1. Create a liveness session.
2. Randomly select a challenge sequence.
3. Stream frames from the camera.
4. Detect completed actions in order.
5. Fail if time expires, the face disappears, or spoofing risk is too high.
6. Mark the session complete only when all challenges are satisfied.

## Current Gaps

The code in `ml-service/liveness_detection.py` is a good prototype, but it has several gaps for production use.

- blink detection is threshold-based and does not enforce a per-session challenge count of two blinks
- head movement detection tracks left, right, up, and down, but it does not randomize or enforce challenge order
- motion detection is frame-difference based and can be fooled by recorded video playback
- spoofing detection is heuristic and can be bypassed by controlled replay attacks
- the current API runs liveness on a frame batch rather than a session-bound interactive challenge

## Recommended Detection Signals

### Blink Detection

- use eye aspect ratio from Face Mesh landmarks
- require at least two valid blink events for the challenge set
- reject if the blink pattern is too uniform or too fast to be natural

### Mouth Open Detection

- track upper-lower lip distance using Face Mesh landmarks
- require mouth opening when prompted
- combine with blink to reduce replay attack success

### Head Movement Detection

- estimate yaw and pitch from landmark geometry
- issue a randomized direction challenge
- require the detected movement to exceed calibrated thresholds

## Randomized Challenges

Recommended challenge generator:

- choose two or three prompts at random per session
- never repeat the same sequence twice in a row for the same user
- bind the challenge to a short-lived session nonce
- discard the session if the prompt is not answered in time

## API Shape Recommendation

The current frame-sequence endpoints can be evolved into a session model.

Suggested flow:

1. `POST /liveness/start` returns a challenge session and prompt list.
2. `POST /liveness/step` submits frames for the current prompt.
3. `POST /liveness/complete` returns a signed verification result.

## Testing Targets

- single blink detection
- double blink challenge
- left/right/up/down movement detection
- mouth-open prompt detection
- no-face rejection
- replay-video rejection

## Acceptance Criteria

- randomized challenge prompts are enforced
- the liveness session cannot be reused after completion
- the user must complete all required actions in order
- the system fails closed when Face Mesh landmarks are missing
