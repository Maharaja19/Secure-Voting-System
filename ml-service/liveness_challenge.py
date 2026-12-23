"""
Challenge-response liveness (Phase 1, finding H1).

The backend issues a random, single-use sequence of actions (e.g.
["turn_left", "blink", "turn_right", "blink"]). The client records a short frame
sequence while the user performs them. This module checks, per frame, the
normalised head yaw and the eye aspect ratio (EAR), and verifies that the
requested actions occur IN ORDER, with no unrequested head turns in between.

Design notes / limitations (see docs/security/phase-1-security-remediation.md):
- Yaw is normalised by inter-ocular distance, so rotating or tilting a flat
  printed photo does not produce a "turn" (both quantities scale together).
- A static photo or a screen showing a still image cannot blink.
- An unrequested head turn fails the attempt, so a generic "do every movement"
  recording does not satisfy an arbitrary challenge.
- This does NOT defeat a real-time deepfake or a live accomplice / puppeted
  video that follows the on-screen instructions. Frame timing is client-
  controlled. It raises the cost of photo and replay attacks; it is not
  certified presentation-attack detection (ISO/IEC 30107-3).

`evaluate_challenge` is pure (no ML dependencies) so it can be unit tested with
synthetic observations. `extract_observations` uses MediaPipe Face Mesh.
"""

from statistics import median
from typing import Dict, List, Optional

import numpy as np

ACTIONS = ('turn_left', 'turn_right', 'blink')
MIN_SEQUENCE_LENGTH = 3
MAX_SEQUENCE_LENGTH = 5
MIN_FRAMES = 12
MAX_FRAMES = 40
BASELINE_FRAMES = 3

MIN_FACE_RATIO = 0.8       # fraction of frames with a detected face
FRONTAL_MAX_YAW = 0.15     # baseline must be roughly frontal
YAW_DELTA = 0.20           # normalised yaw change that counts as a turn
EAR_CLOSED = 0.18          # eyes closed
EAR_OPEN = 0.22            # eyes open again

# Landmark indices (MediaPipe Face Mesh)
NOSE_TIP = 1
LEFT_EYE_OUTER = 33
RIGHT_EYE_OUTER = 263
LEFT_EYE = (33, 160, 158, 133, 153, 144)
RIGHT_EYE = (362, 385, 387, 263, 373, 380)


def validate_sequence(sequence) -> bool:
    if not isinstance(sequence, list):
        return False
    if not MIN_SEQUENCE_LENGTH <= len(sequence) <= MAX_SEQUENCE_LENGTH:
        return False
    if any(step not in ACTIONS for step in sequence):
        return False
    return all(sequence[i] != sequence[i + 1] for i in range(len(sequence) - 1))


def _fail(reason: str, completed: int = 0) -> Dict:
    return {'passed': False, 'reason': reason, 'completed_steps': completed, 'step_frames': []}


def _turn_direction(yaw: float, baseline: float) -> Optional[str]:
    """Raw (non-mirrored) camera image: when the user turns to THEIR left the
    nose moves to the image's right, i.e. normalised yaw increases."""
    delta = yaw - baseline
    if delta >= YAW_DELTA:
        return 'turn_left'
    if delta <= -YAW_DELTA:
        return 'turn_right'
    return None


def evaluate_challenge(observations: List[Dict], sequence: List[str]) -> Dict:
    """
    observations: per-frame dicts {face: bool, yaw: float, ear: float}
    sequence:     ordered list of actions from ACTIONS
    Returns {passed, reason, completed_steps, step_frames}.
    """
    if not validate_sequence(sequence):
        return _fail('invalid_challenge')
    if not MIN_FRAMES <= len(observations) <= MAX_FRAMES:
        return _fail('frame_count')

    with_face = [i for i, o in enumerate(observations) if o.get('face')]
    if len(with_face) / len(observations) < MIN_FACE_RATIO:
        return _fail('face_not_tracked')

    baseline_idx = with_face[:BASELINE_FRAMES]
    if len(baseline_idx) < BASELINE_FRAMES:
        return _fail('no_baseline')
    baseline = median(observations[i]['yaw'] for i in baseline_idx)
    if abs(baseline) > FRONTAL_MAX_YAW:
        return _fail('not_frontal_start')

    cursor = baseline_idx[-1] + 1
    step_frames = []
    for step_no, action in enumerate(sequence):
        found = None
        eyes_closed_at = None
        for i in range(cursor, len(observations)):
            obs = observations[i]
            if not obs.get('face'):
                continue
            turn = _turn_direction(obs['yaw'], baseline)
            if action in ('turn_left', 'turn_right'):
                if turn == action:
                    found = i
                    break
                if turn is not None:
                    return _fail('unexpected_action', step_no)
            else:  # blink: eyes closed, then open again
                if turn is not None:
                    return _fail('unexpected_action', step_no)
                if eyes_closed_at is None and obs['ear'] <= EAR_CLOSED:
                    eyes_closed_at = i
                elif eyes_closed_at is not None and obs['ear'] >= EAR_OPEN:
                    found = i
                    break
        if found is None:
            return _fail('step_not_observed', step_no)
        step_frames.append(found)
        # Next action must start from a neutral pose: skip frames until the head
        # is back near the baseline (prevents one held pose satisfying 2 steps).
        cursor = found + 1
        if action in ('turn_left', 'turn_right'):
            while cursor < len(observations) and (
                not observations[cursor].get('face') or
                _turn_direction(observations[cursor]['yaw'], baseline) == action
            ):
                cursor += 1

    return {'passed': True, 'reason': 'ok', 'completed_steps': len(sequence), 'step_frames': step_frames}


def _ear(points: np.ndarray) -> float:
    a = np.linalg.norm(points[1] - points[5])
    b = np.linalg.norm(points[2] - points[4])
    c = np.linalg.norm(points[0] - points[3])
    return float((a + b) / (2.0 * c)) if c > 0 else 0.0


def extract_observations(frames_bgr: List[np.ndarray]) -> List[Dict]:
    """Per-frame yaw/EAR using MediaPipe Face Mesh (one tracker per request)."""
    import cv2
    import mediapipe as mp

    observations = []
    with mp.solutions.face_mesh.FaceMesh(
        static_image_mode=False,
        max_num_faces=2,
        refine_landmarks=False,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ) as mesh:
        for frame in frames_bgr:
            result = mesh.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            faces = result.multi_face_landmarks or []
            if len(faces) != 1:
                # No face, or more than one face (accomplice / screen + person)
                observations.append({'face': False, 'yaw': 0.0, 'ear': 0.0})
                continue
            lm = faces[0].landmark
            eye_span = abs(lm[RIGHT_EYE_OUTER].x - lm[LEFT_EYE_OUTER].x)
            if eye_span < 1e-6:
                observations.append({'face': False, 'yaw': 0.0, 'ear': 0.0})
                continue
            centre_x = (lm[LEFT_EYE_OUTER].x + lm[RIGHT_EYE_OUTER].x) / 2.0
            yaw = (lm[NOSE_TIP].x - centre_x) / eye_span
            left = np.array([[lm[i].x, lm[i].y] for i in LEFT_EYE])
            right = np.array([[lm[i].x, lm[i].y] for i in RIGHT_EYE])
            observations.append({'face': True, 'yaw': float(yaw), 'ear': (_ear(left) + _ear(right)) / 2.0})
    return observations
