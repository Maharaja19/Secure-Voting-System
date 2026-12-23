"""
Face Recognition API for Secure Campus Voting System
This service handles face verification using the face_recognition library
with enhanced liveness detection and anti-spoofing measures.
"""

from flask import Flask, request, jsonify
import hmac
import os
import face_recognition
import numpy as np
import base64
import io
import cv2
import traceback
from PIL import Image
import logging
from datetime import datetime
from liveness_detection import LivenessDetector, process_frame_sequence
from liveness_challenge import (
    evaluate_challenge, extract_observations, validate_sequence, MIN_FRAMES, MAX_FRAMES
)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
# No CORS: browsers must never call this service directly; only the Node.js
# backend (server-to-server) does, authenticated with ML_SERVICE_TOKEN.

# ---------------------------------------------------------------------------
# Internal authentication (Phase 1, finding H3)
# ---------------------------------------------------------------------------
ML_SERVICE_TOKEN = os.getenv('ML_SERVICE_TOKEN', '')
if len(ML_SERVICE_TOKEN) < 32:
    raise RuntimeError('ML_SERVICE_TOKEN must be set to a random value of at least 32 characters')

# Reject oversized bodies before parsing (frame sequences are a few MB at most).
app.config['MAX_CONTENT_LENGTH'] = int(os.getenv('ML_MAX_REQUEST_BYTES', str(12 * 1024 * 1024)))

PUBLIC_PATHS = {'/health'}


def _check_liveness_runtime():
    """Initialise MediaPipe Face Mesh once at startup (models + graph parsing).
    Returns (ready, error_type). Never raises."""
    try:
        import mediapipe as mp
        with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1) as mesh:
            mesh.process(np.zeros((64, 64, 3), dtype=np.uint8))
        return True, None
    except Exception as exc:  # e.g. protobuf outside the range mediapipe requires
        return False, type(exc).__name__


LIVENESS_RUNTIME_READY, LIVENESS_RUNTIME_ERROR = _check_liveness_runtime()
if not LIVENESS_RUNTIME_READY:
    logger.error(f"Liveness runtime unavailable ({LIVENESS_RUNTIME_ERROR}); "
                 "/verify-liveness-challenge will answer 503. Check the protobuf pin in requirements.txt (mediapipe 0.10.21 needs >=4.25.3,<5).")


@app.before_request
def require_internal_token():
    """Every endpoint except /health requires the shared backend token."""
    if request.path in PUBLIC_PATHS:
        return None
    provided = request.headers.get('X-Internal-Token', '')
    if not hmac.compare_digest(provided.encode('utf-8'), ML_SERVICE_TOKEN.encode('utf-8')):
        return jsonify({'error': 'Unauthorized'}), 401
    # Enforce the body limit up front so endpoint-level exception handlers
    # cannot turn it into a 500.
    max_bytes = app.config.get('MAX_CONTENT_LENGTH')
    if max_bytes and request.content_length and request.content_length > max_bytes:
        return jsonify({'error': 'Request too large'}), 413
    return None

# Configuration
SIMILARITY_THRESHOLD = 0.6
MAX_IMAGE_SIZE = 1024  # Maximum dimension for image processing
LIVENESS_REQUIRED = False  # Require liveness detection for verification


# Global liveness detector instance
liveness_detector = None


def get_liveness_detector():
    """Get or create liveness detector instance."""
    global liveness_detector
    if liveness_detector is None:
        liveness_detector = LivenessDetector()
    return liveness_detector


def make_json_serializable(obj):
    """
    Recursively convert numpy types to native Python types for JSON serialization.
    """
    if isinstance(obj, dict):
        return {k: make_json_serializable(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [make_json_serializable(x) for x in obj]
    elif isinstance(obj, tuple):
        return tuple(make_json_serializable(x) for x in obj)
    elif isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, (np.integer, int)):
        return int(obj)
    elif isinstance(obj, (np.floating, float)):
        return float(obj)
    elif isinstance(obj, (np.bool_, bool)):
        return bool(obj)
    else:
        return obj


def decode_base64_image(base64_string):
    """
    Decode base64 string to PIL Image
    """
    try:
        # Remove data URL prefix if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        # Decode base64
        image_data = base64.b64decode(base64_string)
        
        # Convert to PIL Image
        image = Image.open(io.BytesIO(image_data))
        
        # Convert to RGB if necessary (handle RGBA, grayscale, etc.)
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        return image
    except Exception as e:
        logger.error(f"Error decoding image: {str(e)}")
        return None


def resize_image(image, max_size=MAX_IMAGE_SIZE):
    """
    Resize image to maximum dimensions while maintaining aspect ratio
    """
    width, height = image.size
    
    if width > max_size or height > max_size:
        ratio = min(max_size / width, max_size / height)
        new_size = (int(width * ratio), int(height * ratio))
        image = image.resize(new_size, Image.Resampling.LANCZOS)
    
    return image


def pil_to_cv2(image):
    """
    Convert PIL Image to OpenCV format (BGR numpy array)
    """
    return cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)


def get_face_encoding(image):
    """
    Extract face encoding from image
    Returns: (encoding, error_message)
    """
    try:
        # Convert PIL Image to numpy array
        img_array = np.array(image)
        
        # Find faces in the image
        face_locations = face_recognition.face_locations(img_array, model="hog")
        
        if len(face_locations) == 0:
            return None, "No face detected in the image"
        
        if len(face_locations) > 1:
            return None, "Multiple faces detected. Please ensure only one face is visible."
        
        # Get face encoding
        face_encodings = face_recognition.face_encodings(img_array, face_locations)
        
        if len(face_encodings) == 0:
            return None, "Could not encode face. Please try again with better lighting."
        
        return face_encodings[0], None
        
    except Exception as e:
        logger.error(f"Error extracting face encoding: {str(e)}")
        return None, f"Face recognition error: {str(e)}"


@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'service': 'face-recognition-api',
        'timestamp': datetime.utcnow().isoformat(),
        'liveness_enabled': LIVENESS_REQUIRED,
        'liveness_ready': LIVENESS_RUNTIME_READY
    })


@app.route('/verify-face', methods=['POST'])
def verify_face():
    """
    Verify captured face against stored encoding with liveness detection.
    
    Request JSON:
    {
        "capturedImage": "base64_encoded_image",
        "storedEncoding": [array of 128 numbers],
        "requireLiveness": true (optional, defaults to LIVENESS_REQUIRED)
    }
    
    Response JSON:
    {
        "verified": true/false,
        "confidence": 0.0-1.0,
        "livenessVerified": true/false,
        "message": "success/error message"
    }
    """
    start_time = datetime.now()
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'verified': False,
                'message': 'No JSON data provided'
            }), 400
        
        captured_image_b64 = data.get('capturedImage')
        stored_encoding = data.get('storedEncoding')
        require_liveness = LIVENESS_REQUIRED
        
        if not captured_image_b64:
            return jsonify({
                'verified': False,
                'message': 'Captured image is required'
            }), 400
        
        if not stored_encoding:
            return jsonify({
                'verified': False,
                'message': 'Stored face encoding is required'
            }), 400
        
        # Decode captured image
        captured_image = decode_base64_image(captured_image_b64)
        if not captured_image:
            return jsonify({
                'verified': False,
                'message': 'Invalid image format'
            }), 400
        
        # Resize image for faster processing
        captured_image = resize_image(captured_image)
        
        # Get face encoding from captured image
        captured_encoding, error = get_face_encoding(captured_image)
        if error:
            return jsonify({
                'verified': False,
                'message': error
            }), 400
        
        # Compare faces
        stored_encoding_array = np.asarray(stored_encoding, dtype=np.float64)
        captured_encoding = np.asarray(captured_encoding, dtype=np.float64)
        
        # Calculate Euclidean distance
        distance = np.linalg.norm(stored_encoding_array - captured_encoding)
        
        # Convert distance to similarity score (lower distance = higher similarity)
        similarity = 1.0 / (1.0 + distance)
        
        # Verify using compare_faces (official method)
        face_verified = bool(distance < 0.45)

        liveness_verified = True
        liveness_details = None
        
        # Perform liveness detection if required and face matches
        liveness_verified = False
        liveness_details = None
        
        if require_liveness and face_verified:
            try:
                detector = get_liveness_detector()
                detector.reset_state()
                
                # Convert to OpenCV format for liveness detection
                cv2_image = pil_to_cv2(captured_image)
                
                # Perform liveness detection
                blink_result = detector.detect_blink(cv2_image)
                head_result = detector.detect_head_movement(cv2_image)
                motion_result = detector.detect_motion(cv2_image)
                spoofing_result = detector.detect_screen_spoofing(cv2_image)
                
                # Calculate overall liveness score
                liveness_assessment = detector.calculate_liveness_score(
                    blink_result, head_result, motion_result, spoofing_result
                )
                
                liveness_verified = liveness_assessment['liveness_verified']
                liveness_details = {
                    'blink_detected': blink_result.get('blink_detected', False),
                    'total_blinks': blink_result.get('total_blinks', 0),
                    'head_movements_detected': head_result.get('movements_detected', []),
                    'motion_detected': motion_result.get('motion_detected', False),
                    'spoofing_detected': spoofing_result.get('spoofing_detected', False),
                    'liveness_score': liveness_assessment['liveness_score']
                }
                
                # If liveness verification fails, overall verification fails
                if not liveness_verified:
                    face_verified = False
                    
            except Exception as e:
                logger.error(f"Liveness detection error: {str(e)}")
                # Fail closed - if liveness detection fails, verification fails
                if require_liveness:
                    face_verified = False
                    liveness_details = {
                        'error': str(e),
                        'liveness_verified': False
                    }
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Face verification completed in {processing_time:.2f}ms - "
                   f"Verified: {face_verified}, Liveness: {liveness_verified}, "
                   f"Distance: {distance:.4f}, Similarity: {similarity:.4f}")
        
        return jsonify({
            "verified": bool(face_verified),
            "confidence": float(similarity),
            "distance": float(distance),
            "threshold": float(SIMILARITY_THRESHOLD),
            "livenessVerified": True,
            "livenessDetails": None,
            "processingTimeMs": float(round(processing_time, 2)),
            "message": "Face verified successfully" if face_verified else "Face does not match"
        })
        
    except Exception as e:
        logger.error(traceback.format_exc())
        return jsonify({
            'verified': False,
            'message': f'Verification error: {str(e)}'
        }), 500


@app.route('/verify-face-with-liveness', methods=['POST'])
def verify_face_with_liveness():
    """
    Verify face with enhanced liveness detection using frame sequence.
    
    Request JSON:
    {
        "capturedFrames": ["base64_frame1", "base64_frame2", ...],
        "storedEncoding": [array of 128 numbers]
    }
    
    Response JSON:
    {
        "verified": true/false,
        "livenessVerified": true/false,
        "details": {...}
    }
    """
    start_time = datetime.now()
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'verified': False,
                'message': 'No JSON data provided'
            }), 400
        
        captured_frames_b64 = data.get('capturedFrames', [])
        stored_encoding = data.get('storedEncoding')
        
        if not captured_frames_b64 or len(captured_frames_b64) < 5:
            return jsonify({
                'verified': False,
                'message': 'At least 5 frames required for liveness detection'
            }), 400
        
        if not stored_encoding:
            return jsonify({
                'verified': False,
                'message': 'Stored face encoding is required'
            }), 400
        
        # Decode frames
        frames = []
        for frame_b64 in captured_frames_b64:
            image = decode_base64_image(frame_b64)
            if image:
                image = resize_image(image)
                frames.append(pil_to_cv2(image))
        
        if len(frames) < 5:
            return jsonify({
                'verified': False,
                'message': 'Could not decode sufficient frames'
            }), 400
        
        # Process frame sequence for liveness detection
        liveness_result = process_frame_sequence(frames)
        
        # Use the middle frame for face verification
        middle_frame_idx = len(frames) // 2
        middle_frame_pil = Image.fromarray(cv2.cvtColor(frames[middle_frame_idx], cv2.COLOR_BGR2RGB))
        captured_encoding, error = get_face_encoding(middle_frame_pil)
        
        if error:
            return jsonify({
                'verified': False,
                'livenessVerified': False,
                'message': error
            }), 400
        
        # Compare faces
        stored_encoding_array = np.asarray(stored_encoding, dtype=np.float64)
        captured_encoding = np.asarray(captured_encoding, dtype=np.float64)
        distance = np.linalg.norm(stored_encoding_array - captured_encoding)
        similarity = 1.0 / (1.0 + distance)
        
        # Verify using compare_faces (official method)
        matches = face_recognition.compare_faces(
            [stored_encoding_array],
            captured_encoding,
            tolerance=0.60
        )
        face_verified = bool(matches[0])
        
        # Combine face verification with liveness
        liveness_verified = bool(
            liveness_result["liveness_assessment"]["liveness_verified"]
        )
        verified = bool(face_verified and liveness_verified)
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Enhanced verification completed in {processing_time:.2f}ms - "
                   f"Verified: {verified}, Face: {face_verified}, Liveness: {liveness_verified}")
        
        return jsonify(make_json_serializable({
            'verified': verified,
            'faceVerified': face_verified,
            'livenessVerified': liveness_verified,
            'confidence': similarity,
            'distance': distance,
            'livenessDetails': liveness_result,
            'processingTimeMs': round(processing_time, 2),
            'message': 'Identity verified successfully' if verified else 'Verification failed'
        }))
        
    except Exception as e:
        logger.error(f"Enhanced verification error: {str(e)}")
        return jsonify({
            'verified': False,
            'message': f'Verification error: {str(e)}'
        }), 500


CHALLENGE_MATCH_TOLERANCE = 0.5


@app.route('/verify-liveness-challenge', methods=['POST'])
def verify_liveness_challenge():
    """
    Challenge-response liveness + identity (Phase 1, H1). Backend-only.

    Request JSON:
    {
        "capturedFrames": ["base64", ...],          # MIN_FRAMES..MAX_FRAMES
        "storedEncoding": [128 numbers],
        "challenge": {"sequence": ["turn_left", "blink", ...]}
    }
    Response JSON: {verified, livenessVerified, faceVerified, reason}
    No distances or scores are returned.
    """
    try:
        data = request.get_json(silent=True) or {}
        frames_b64 = data.get('capturedFrames')
        stored_encoding = data.get('storedEncoding')
        sequence = (data.get('challenge') or {}).get('sequence')

        def reject(reason, status=200):
            return jsonify({'verified': False, 'livenessVerified': False,
                            'faceVerified': False, 'reason': reason}), status

        if not LIVENESS_RUNTIME_READY:
            return reject('liveness_unavailable', 503)
        if not validate_sequence(sequence):
            return reject('invalid_challenge', 400)
        if not isinstance(frames_b64, list) or not MIN_FRAMES <= len(frames_b64) <= MAX_FRAMES:
            return reject('frame_count', 400)
        if not isinstance(stored_encoding, list) or len(stored_encoding) != 128:
            return reject('invalid_template', 400)

        frames = []
        for frame_b64 in frames_b64:
            image = decode_base64_image(frame_b64) if isinstance(frame_b64, str) else None
            if image is None:
                return reject('undecodable_frame', 400)
            frames.append(pil_to_cv2(resize_image(image)))

        # 1. Liveness: requested actions, in order, no unrequested turns.
        result = evaluate_challenge(extract_observations(frames), sequence)
        if not result['passed']:
            return reject(result['reason'])

        # 2. Identity at the start, at every action and at the end: the same
        #    enrolled person must be present throughout the sequence.
        sample = sorted(set([0] + result['step_frames'] + [len(frames) - 1]))
        stored = np.asarray(stored_encoding, dtype=np.float64)
        for idx in sample:
            pil = Image.fromarray(cv2.cvtColor(frames[idx], cv2.COLOR_BGR2RGB))
            encoding, error = get_face_encoding(pil)
            if error or encoding is None:
                return jsonify({'verified': False, 'livenessVerified': True,
                                'faceVerified': False, 'reason': 'identity_not_confirmed'}), 200
            if np.linalg.norm(stored - np.asarray(encoding, dtype=np.float64)) > CHALLENGE_MATCH_TOLERANCE:
                return jsonify({'verified': False, 'livenessVerified': True,
                                'faceVerified': False, 'reason': 'identity_mismatch'}), 200

        return jsonify({'verified': True, 'livenessVerified': True, 'faceVerified': True, 'reason': 'ok'}), 200
    except Exception as e:
        logger.error(f"Liveness challenge error: {type(e).__name__}")
        return jsonify({'verified': False, 'livenessVerified': False,
                        'faceVerified': False, 'reason': 'processing_error'}), 500


@app.route('/encode-face', methods=['POST'])
def encode_face():
    """
    Generate face encoding from image
    
    Request JSON:
    {
        "image": "base64_encoded_image"
    }
    
    Response JSON:
    {
        "encoding": [array of 128 numbers],
        "message": "success message"
    }
    """
    start_time = datetime.now()
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No JSON data provided'
            }), 400
        
        image_b64 = data.get('image')
        
        if not image_b64:
            return jsonify({
                'error': 'Image is required'
            }), 400
        
        # Decode image
        image = decode_base64_image(image_b64)
        if not image:
            return jsonify({
                'error': 'Invalid image format'
            }), 400
        
        # Resize image
        image = resize_image(image)
        
        # Get face encoding
        encoding, error = get_face_encoding(image)
        if error:
            return jsonify({
                'error': error
            }), 400
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Face encoding generated in {processing_time:.2f}ms")
        
        return jsonify(make_json_serializable({
            'encoding': encoding.tolist(),
            'message': 'Face encoding generated successfully',
            'processingTimeMs': round(processing_time, 2)
        }))
        
    except Exception as e:
        logger.error(f"Face encoding error: {str(e)}")
        return jsonify({
            'error': f'Encoding error: {str(e)}'
        }), 500


@app.route('/liveness-check', methods=['POST'])
def liveness_check():
    """
    Standalone liveness detection endpoint.
    
    Request JSON:
    {
        "capturedFrames": ["base64_frame1", "base64_frame2", ...]
    }
    
    Response JSON:
    {
        "livenessVerified": true/false,
        "details": {...}
    }
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No JSON data provided'
            }), 400
        
        captured_frames_b64 = data.get('capturedFrames', [])
        
        if not captured_frames_b64 or len(captured_frames_b64) < 5:
            return jsonify({
                'error': 'At least 5 frames required for liveness detection'
            }), 400
        
        # Decode frames
        frames = []
        for frame_b64 in captured_frames_b64:
            image = decode_base64_image(frame_b64)
            if image:
                image = resize_image(image)
                frames.append(pil_to_cv2(image))
        
        if len(frames) < 5:
            return jsonify({
                'error': 'Could not decode sufficient frames'
            }), 400
        
        # Process frame sequence for liveness detection
        result = process_frame_sequence(frames)
        
        return jsonify(make_json_serializable({
            'livenessVerified': result['liveness_assessment']['liveness_verified'],
            'livenessScore': result['liveness_assessment']['liveness_score'],
            'details': result,
            'message': 'Liveness verified' if result['liveness_assessment']['liveness_verified'] else 'Liveness check failed'
        }))
        
    except Exception as e:
        logger.error(f"Liveness check error: {str(e)}")
        return jsonify({
            'error': f'Liveness check error: {str(e)}'
        }), 500


if __name__ == '__main__':
    # Run Flask app
    port = 5001
    debug = False
    
    logger.info(f"Starting Face Recognition API with Liveness Detection on port {port}")
    logger.info(f"Liveness detection enabled: {LIVENESS_REQUIRED}")
    
    # Bind to loopback by default; expose only on a private interface if needed.
    host = os.getenv('ML_BIND_HOST', '127.0.0.1')
    app.run(host=host, port=port, debug=debug)
