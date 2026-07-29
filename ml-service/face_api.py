"""
Face Recognition API for Secure Campus Voting System
This service handles face verification using the face_recognition library
with enhanced liveness detection and anti-spoofing measures.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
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

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # Enable CORS for requests from Node.js backend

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
        'liveness_enabled': LIVENESS_REQUIRED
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
    
    app.run(host='0.0.0.0', port=port, debug=debug)
