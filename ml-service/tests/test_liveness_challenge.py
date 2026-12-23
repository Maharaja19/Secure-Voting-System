"""
Phase 1 tests: challenge-response liveness logic (H1) and internal auth (H3).

Liveness logic is tested with synthetic per-frame observations
{face, yaw, ear}; no real biometric data is used.
"""
import os
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
SERVICE_DIR = os.path.dirname(HERE)
sys.path.insert(0, SERVICE_DIR)

from liveness_challenge import (  # noqa: E402
    evaluate_challenge, validate_sequence, YAW_DELTA, EAR_CLOSED, EAR_OPEN
)

NEUTRAL = {'face': True, 'yaw': 0.0, 'ear': 0.30}
LEFT = {'face': True, 'yaw': YAW_DELTA + 0.1, 'ear': 0.30}
RIGHT = {'face': True, 'yaw': -(YAW_DELTA + 0.1), 'ear': 0.30}
CLOSED = {'face': True, 'yaw': 0.0, 'ear': EAR_CLOSED - 0.05}
OPEN = {'face': True, 'yaw': 0.0, 'ear': EAR_OPEN + 0.05}
NOFACE = {'face': False, 'yaw': 0.0, 'ear': 0.0}

ACTION_FRAMES = {
    'turn_left': [NEUTRAL, LEFT, LEFT, NEUTRAL],
    'turn_right': [NEUTRAL, RIGHT, RIGHT, NEUTRAL],
    'blink': [NEUTRAL, CLOSED, CLOSED, OPEN],
}


def perform(sequence, baseline=4):
    frames = [NEUTRAL] * baseline
    for action in sequence:
        frames += ACTION_FRAMES[action]
    return frames


SEQ = ['turn_left', 'blink', 'turn_right', 'blink']


def test_valid_performance_passes():
    result = evaluate_challenge(perform(SEQ), SEQ)
    assert result['passed'] is True
    assert len(result['step_frames']) == 4


def test_static_photo_fails():
    # A photo: constant pose, eyes never close.
    assert evaluate_challenge([NEUTRAL] * 20, SEQ)['passed'] is False


def test_wrong_order_fails():
    performed = ['turn_right', 'blink', 'turn_left', 'blink']
    result = evaluate_challenge(perform(performed), SEQ)
    assert result['passed'] is False
    assert result['reason'] == 'unexpected_action'


def test_replayed_recording_of_another_challenge_fails():
    recorded_for = ['turn_right', 'blink', 'turn_left', 'blink']
    assert evaluate_challenge(perform(recorded_for), SEQ)['passed'] is False


def test_do_every_movement_recording_fails():
    # Generic video: left, right, blink, left, right, blink ...
    generic = perform(['turn_left', 'turn_right', 'blink', 'turn_left', 'turn_right'])
    assert evaluate_challenge(generic[:40], ['turn_right', 'blink', 'turn_left'])['passed'] is False


def test_missing_step_fails():
    result = evaluate_challenge(perform(SEQ[:3]) + [NEUTRAL] * 2, SEQ)
    assert result['passed'] is False
    assert result['reason'] == 'step_not_observed'


def test_held_pose_cannot_satisfy_two_turn_steps():
    seq = ['turn_left', 'blink', 'turn_left']
    frames = [NEUTRAL] * 4 + [LEFT] * 3 + [NEUTRAL] + [CLOSED, OPEN] + [NEUTRAL] * 4
    assert evaluate_challenge(frames, seq)['passed'] is False


def test_face_must_be_tracked():
    frames = perform(SEQ)
    frames = [NOFACE if i % 3 == 0 else f for i, f in enumerate(frames)]
    assert evaluate_challenge(frames, SEQ)['reason'] == 'face_not_tracked'


def test_must_start_frontal():
    frames = [LEFT] * 4 + perform(SEQ, baseline=0)
    assert evaluate_challenge(frames, SEQ)['reason'] == 'not_frontal_start'


def test_frame_count_limits():
    assert evaluate_challenge([NEUTRAL] * 5, SEQ)['reason'] == 'frame_count'
    assert evaluate_challenge([NEUTRAL] * 41, SEQ)['reason'] == 'frame_count'


@pytest.mark.parametrize('seq', [
    [], ['blink'], ['turn_left', 'turn_left', 'blink'], ['jump', 'blink', 'turn_left'],
    'turn_left', ['turn_left', 'blink', 'turn_right', 'blink', 'turn_left', 'blink']
])
def test_invalid_challenges_rejected(seq):
    assert validate_sequence(seq) is False
    assert evaluate_challenge(perform(['turn_left', 'blink', 'turn_right']), seq)['passed'] is False


# ---------------------------------------------------------------------------
# H3: internal authentication of the Flask service
# ---------------------------------------------------------------------------
TOKEN = 'pytest-internal-token-' + 'x' * 32


@pytest.fixture(scope='module')
def client():
    os.environ['ML_SERVICE_TOKEN'] = TOKEN
    os.environ['ML_MAX_REQUEST_BYTES'] = str(64 * 1024)
    import face_api  # noqa: WPS433
    face_api.app.config['MAX_CONTENT_LENGTH'] = 64 * 1024
    return face_api.app.test_client()


def test_service_refuses_to_start_without_token():
    env = {k: v for k, v in os.environ.items() if k != 'ML_SERVICE_TOKEN'}
    proc = subprocess.run([sys.executable, '-c', 'import face_api'], cwd=SERVICE_DIR,
                          env=env, capture_output=True, text=True, timeout=120)
    assert proc.returncode != 0
    assert 'ML_SERVICE_TOKEN' in proc.stderr


def test_health_is_public(client):
    assert client.get('/health').status_code == 200


@pytest.mark.parametrize('path', ['/encode-face', '/verify-face', '/verify-face-with-liveness',
                                  '/verify-liveness-challenge', '/liveness-check'])
def test_sensitive_endpoints_require_token(client, path):
    assert client.post(path, json={}).status_code == 401
    assert client.post(path, json={}, headers={'X-Internal-Token': 'wrong'}).status_code == 401
    assert client.post(path, json={}, headers={'X-Internal-Token': TOKEN}).status_code != 401


def test_no_cors_headers(client):
    res = client.post('/encode-face', json={}, headers={'Origin': 'https://evil.example', 'X-Internal-Token': TOKEN})
    assert 'Access-Control-Allow-Origin' not in res.headers


def test_oversized_body_rejected(client):
    res = client.post('/verify-liveness-challenge', data='x' * (128 * 1024),
                      headers={'X-Internal-Token': TOKEN, 'Content-Type': 'application/json'})
    assert res.status_code == 413


def test_challenge_endpoint_validates_input_and_returns_no_scores(client, monkeypatch):
    import face_api
    monkeypatch.setattr(face_api, 'LIVENESS_RUNTIME_READY', True)
    res = client.post('/verify-liveness-challenge', headers={'X-Internal-Token': TOKEN},
                      json={'capturedFrames': ['x'] * 12, 'storedEncoding': [0.0] * 128,
                            'challenge': {'sequence': ['turn_left', 'turn_left', 'blink']}})
    assert res.status_code == 400
    body = res.get_json()
    assert body['verified'] is False
    assert 'distance' not in body and 'confidence' not in body


def test_extraction_failure_fails_closed(client, monkeypatch):
    import face_api
    monkeypatch.setattr(face_api, 'LIVENESS_RUNTIME_READY', True)

    def boom(_frames):
        raise RuntimeError('mediapipe unavailable')

    monkeypatch.setattr(face_api, 'extract_observations', boom)
    monkeypatch.setattr(face_api, 'decode_base64_image', lambda _b: __import__('PIL.Image', fromlist=['Image']).new('RGB', (32, 32)))
    res = client.post('/verify-liveness-challenge', headers={'X-Internal-Token': TOKEN},
                      json={'capturedFrames': ['x'] * 12, 'storedEncoding': [0.0] * 128,
                            'challenge': {'sequence': ['turn_left', 'blink', 'turn_right']}})
    body = res.get_json()
    assert res.status_code == 500
    assert body['verified'] is False and body['livenessVerified'] is False


def test_runtime_not_ready_answers_503_and_health_reports_it(client, monkeypatch):
    import face_api
    monkeypatch.setattr(face_api, 'LIVENESS_RUNTIME_READY', False)
    res = client.post('/verify-liveness-challenge', headers={'X-Internal-Token': TOKEN},
                      json={'capturedFrames': ['x'] * 12, 'storedEncoding': [0.0] * 128,
                            'challenge': {'sequence': ['turn_left', 'blink', 'turn_right']}})
    assert res.status_code == 503
    assert res.get_json()['verified'] is False
    assert client.get('/health').get_json()['liveness_ready'] is False


def _installed(metadata, name):
    try:
        metadata.version(name)
        return True
    except metadata.PackageNotFoundError:
        return False


def test_runtime_dependencies_are_compatible():
    """Environment guard: the installed protobuf must satisfy the range mediapipe
    itself declares (0.10.7: <4; 0.10.21: >=4.25.3,<5), exactly one OpenCV
    distribution may be installed, and Face Mesh must initialise with its bundled
    models. Fails loudly in a broken interpreter."""
    from importlib import metadata
    from packaging.requirements import Requirement
    import google.protobuf
    import mediapipe as mp
    import numpy as np
    protobuf_reqs = [Requirement(r) for r in (metadata.requires('mediapipe') or [])
                     if Requirement(r).name == 'protobuf' and not Requirement(r).marker]
    assert protobuf_reqs, 'mediapipe metadata declares no protobuf requirement'
    for req in protobuf_reqs:
        assert req.specifier.contains(google.protobuf.__version__, prereleases=True), \
            f'protobuf {google.protobuf.__version__} is incompatible with mediapipe {mp.__version__} ({req.specifier})'
    opencv = [d for d in ('opencv-python', 'opencv-contrib-python',
                          'opencv-python-headless', 'opencv-contrib-python-headless')
              if _installed(metadata, d)]
    assert len(opencv) == 1, f'exactly one OpenCV distribution must be installed, found {opencv}'
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1) as mesh:
        assert mesh.process(np.zeros((64, 64, 3), dtype=np.uint8)).multi_face_landmarks is None
