"""
Face Recognition API for Secure Campus Voting System
This service handles face verification using the face_recognition library.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import face_recognition
import numpy as np
import base64
import io
from PIL import Image
import logging
from datetime import datetime

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # Enable CORS for requests from Node.js backend

# Configuration
SIMILARITY_THRESHOLD = 0.6
MAX_IMAGE_SIZE = 1024  # Maximum dimension for image processing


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


def get_face_encoding(image):
    """
    Extract face encoding from image
    Returns: (encoding, error_message)
    """
    try:
        # Convert PIL Image to numpy array
        img_array = np.array(image)
        
        # Find faces in the image
        face_locations = face_recognition.face_locations(img_array)
        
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
        'timestamp': datetime.utcnow().isoformat()
    })


@app.route('/verify-face', methods=['POST'])
def verify_face():
    """
    Verify captured face against stored encoding
    
    Request JSON:
    {
        "capturedImage": "base64_encoded_image",
        "storedEncoding": [array of 128 numbers]
    }
    
    Response JSON:
    {
        "verified": true/false,
        "confidence": 0.0-1.0,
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
        stored_encoding_array = np.array(stored_encoding)
        
        # Calculate Euclidean distance
        distance = np.linalg.norm(stored_encoding_array - captured_encoding)
        
        # Convert distance to similarity score (lower distance = higher similarity)
        # Typical distances: 0.4-0.6 for same person, 0.6+ for different people
        similarity = 1.0 / (1.0 + distance)
        
        # Verify using threshold
        verified = distance <= SIMILARITY_THRESHOLD
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Face verification completed in {processing_time:.2f}ms - "
                   f"Verified: {verified}, Distance: {distance:.4f}, "
                   f"Similarity: {similarity:.4f}")
        
        return jsonify({
            'verified': verified,
            'confidence': float(similarity),
            'distance': float(distance),
            'threshold': SIMILARITY_THRESHOLD,
            'processingTimeMs': round(processing_time, 2),
            'message': 'Face verified successfully' if verified else 'Face does not match'
        })
        
    except Exception as e:
        logger.error(f"Face verification error: {str(e)}")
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
        
        return jsonify({
            'encoding': encoding.tolist(),  # Convert numpy array to list
            'message': 'Face encoding generated successfully',
            'processingTimeMs': round(processing_time, 2)
        })
        
    except Exception as e:
        logger.error(f"Face encoding error: {str(e)}")
        return jsonify({
            'error': f'Encoding error: {str(e)}'
        }), 500


if __name__ == '__main__':
    # Run Flask app
    port = 5001
    debug = False
    
    logger.info(f"Starting Face Recognition API on port {port}")
    
    app.run(host='0.0.0.0', port=port, debug=debug)
