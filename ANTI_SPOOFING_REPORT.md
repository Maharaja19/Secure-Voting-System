# Anti-Spoofing Report

## Threat Model

The face verification system must defend against common presentation attacks, including:

- printed photos
- mobile screen photos
- screenshot attacks
- static image attacks
- replayed camera videos

## Existing Protections

The current Python service already includes several anti-spoofing signals in `ml-service/liveness_detection.py`:

- motion consistency using frame differences
- multi-frame processing for verification
- landmark-driven head movement analysis
- heuristic screen spoofing detection

## Weaknesses In The Current Approach

### Motion Consistency

Simple motion thresholds can be satisfied by a replay video or a screen recording.

### Multi-Frame Validation

Batching frames improves robustness, but it does not guarantee the source is live.

### Landmark Movement Analysis

Landmark motion is useful, but it must be tied to a challenge-response sequence to resist replay attacks.

### Screen Spoofing Heuristics

Blue-tint and high-frequency analysis are not enough on their own.

## Recommended Anti-Spoofing Strategy

Use a fused risk score based on multiple signals rather than a single heuristic.

### Signal 1: Motion Consistency

- require natural inter-frame variation
- reject if motion is absent when movement is expected
- reject if motion is unnaturally uniform across frames

### Signal 2: Multi-Frame Validation

- validate across a minimum number of frames
- ensure temporal consistency of landmarks
- require prompt-specific action completion over time

### Signal 3: Landmark Movement Analysis

- measure jitter, direction changes, and response latency
- compare expected head pose changes against observed movements
- detect overly smooth or repeated motion patterns

### Signal 4: Challenge-Response Validation

- bind the presentation attack detection score to the randomized liveness prompt
- fail if the response is missing, out of order, or repeated from cache

## Additional Defenses

- use camera frame timestamps to detect replay delay patterns
- add session-bound nonces to avoid cross-session reuse
- reject frames when the face disappears and reappears too predictably
- use landmark confidence as part of the spoof risk score

## Logging Requirements

Every anti-spoofing decision should log:

- session ID
- prompt issued
- frame count processed
- detected motion score
- detected landmark score
- spoofing risk score
- final decision

## Acceptance Criteria

- printed photos are rejected
- mobile screen photos are rejected
- screenshot replays are rejected
- static images do not pass without motion and challenge completion
- all failures are logged for audit and tuning
