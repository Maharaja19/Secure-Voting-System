"""
Liveness Detection Module for Face Recognition System
Implements blink detection, head movement verification, and anti-spoofing measures.
"""

import cv2
import numpy as np
import mediapipe as mp
from scipy.spatial import distance as dist
import logging
from typing import Tuple, List, Optional, Dict

logger = logging.getLogger(__name__)

# Constants for Eye Aspect Ratio (EAR)
EAR_THRESHOLD = 0.25
BLINK_CONSEC_FRAMES = 2
BLINK_REQUIRED_COUNT = 1  # Require at least 1 blink for liveness

# Constants for head movement
YAW_THRESHOLD = 0.3  # Radians (~17 degrees)
PITCH_THRESHOLD = 0.2  # Radians (~11 degrees)
HEAD_MOVEMENT_REQUIRED = True

# Constants for anti-spoofing
MOTION_THRESHOLD = 5.0  # Minimum pixel movement between frames
FRAME_DIFF_THRESHOLD = 10.0  # Threshold for frame difference analysis
LIVENESS_SCORE_THRESHOLD = 0.7


class LivenessDetector:
    """
    Comprehensive liveness detection using MediaPipe Face Mesh.
    """
    
    def __init__(self):
        """Initialize MediaPipe Face Mesh and other components."""
        self.mp_face_mesh = mp.solutions.face_mesh
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            static_image_mode=False,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5
        )
        
        # Blink detection state
        self.blink_counter = 0
        self.total_blinks = 0
        self.ear_history = []
        
        # Head movement state
        self.head_pose_history = []
        self.required_movements = {
            'left': False,
            'right': False,
            'up': False,
            'down': False
        }
        
        # Anti-spoofing state
        self.previous_frame = None
        self.frame_diffs = []
        self.motion_scores = []
        
        logger.info("LivenessDetector initialized successfully")
    
    def calculate_ear(self, eye_landmarks: np.ndarray) -> float:
        """
        Calculate Eye Aspect Ratio (EAR) for blink detection.
        
        Args:
            eye_landmarks: Array of 6 eye landmark points (x, y)
            
        Returns:
            EAR value
        """
        # Vertical eye landmarks
        A = dist.euclidean(eye_landmarks[1], eye_landmarks[5])
        B = dist.euclidean(eye_landmarks[2], eye_landmarks[4])
        
        # Horizontal eye landmark
        C = dist.euclidean(eye_landmarks[0], eye_landmarks[3])
        
        # Calculate EAR
        ear = (A + B) / (2.0 * C)
        return ear
    
    def get_eye_landmarks(self, landmarks: List) -> Tuple[np.ndarray, np.ndarray]:
        """
        Extract left and right eye landmarks from Face Mesh landmarks.
        
        Args:
            landmarks: MediaPipe Face Mesh landmarks
            
        Returns:
            Tuple of (left_eye_landmarks, right_eye_landmarks) as numpy arrays
        """
        # Left eye indices (MediaPipe Face Mesh)
        left_eye_indices = [33, 160, 158, 133, 153, 144]
        # Right eye indices
        right_eye_indices = [362, 385, 387, 263, 373, 380]
        
        left_eye = np.array([[landmarks[i].x, landmarks[i].y] for i in left_eye_indices])
        right_eye = np.array([[landmarks[i].x, landmarks[i].y] for i in right_eye_indices])
        
        return left_eye, right_eye
    
    def detect_blink(self, frame: np.ndarray) -> Dict:
        """
        Detect blink in the current frame.
        
        Args:
            frame: Input frame (BGR image)
            
        Returns:
            Dict containing blink detection results
        """
        # Convert BGR to RGB
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        # Process with Face Mesh
        results = self.face_mesh.process(rgb_frame)
        
        if not results.multi_face_landmarks:
            return {
                'blink_detected': False,
                'ear': 0.0,
                'message': 'No face detected'
            }
        
        landmarks = results.multi_face_landmarks[0].landmark
        
        # Get eye landmarks
        left_eye, right_eye = self.get_eye_landmarks(landmarks)
        
        # Calculate EAR for both eyes
        left_ear = self.calculate_ear(left_eye)
        right_ear = self.calculate_ear(right_eye)
        ear = (left_ear + right_ear) / 2.0
        
        # Store EAR history
        self.ear_history.append(ear)
        if len(self.ear_history) > 30:
            self.ear_history.pop(0)
        
        # Detect blink
        blink_detected = False
        if ear < EAR_THRESHOLD:
            self.blink_counter += 1
        else:
            if self.blink_counter >= BLINK_CONSEC_FRAMES:
                self.total_blinks += 1
                blink_detected = True
            self.blink_counter = 0
        
        return {
            'blink_detected': blink_detected,
            'ear': ear,
            'left_ear': left_ear,
            'right_ear': right_ear,
            'total_blinks': self.total_blinks,
            'blink_threshold': EAR_THRESHOLD
        }
    
    def calculate_head_pose(self, landmarks: List) -> Dict:
        """
        Calculate head pose (yaw, pitch, roll) from face landmarks.
        
        Args:
            landmarks: MediaPipe Face Mesh landmarks
            
        Returns:
            Dict containing yaw, pitch, roll angles
        """
        # Key facial landmarks for head pose estimation
        nose_tip = landmarks[1]
        left_eye = landmarks[33]
        right_eye = landmarks[263]
        left_mouth = landmarks[61]
        right_mouth = landmarks[291]
        
        # Calculate yaw (left/right rotation)
        face_center_x = (left_eye.x + right_eye.x) / 2
        yaw = nose_tip.x - face_center_x
        
        # Calculate pitch (up/down rotation)
        face_center_y = (left_eye.y + right_eye.y) / 2
        mouth_center_y = (left_mouth.y + right_mouth.y) / 2
        face_height = mouth_center_y - face_center_y
        pitch = (nose_tip.y - face_center_y) / face_height
        
        # Calculate roll (tilt) using eye line
        roll = np.arctan2(right_eye.y - left_eye.y, right_eye.x - left_eye.x)
        
        return {
            'yaw': yaw,
            'pitch': pitch,
            'roll': roll
        }
    
    def detect_head_movement(self, frame: np.ndarray) -> Dict:
        """
        Detect head movements (left, right, up, down).
        
        Args:
            frame: Input frame (BGR image)
            
        Returns:
            Dict containing head movement detection results
        """
        # Convert BGR to RGB
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        # Process with Face Mesh
        results = self.face_mesh.process(rgb_frame)
        
        if not results.multi_face_landmarks:
            return {
                'movements_detected': [],
                'current_pose': None,
                'message': 'No face detected'
            }
        
        landmarks = results.multi_face_landmarks[0].landmark
        
        # Calculate current head pose
        current_pose = self.calculate_head_pose(landmarks)
        
        # Store pose history
        self.head_pose_history.append(current_pose)
        if len(self.head_pose_history) > 60:  # Keep last 60 frames
            self.head_pose_history.pop(0)
        
        # Detect movements if we have enough history
        movements_detected = []
        if len(self.head_pose_history) >= 10:
            avg_pose = {
                'yaw': np.mean([p['yaw'] for p in self.head_pose_history[-10:]]),
                'pitch': np.mean([p['pitch'] for p in self.head_pose_history[-10:]])
            }
            
            # Check for left turn
            if current_pose['yaw'] < avg_pose['yaw'] - YAW_THRESHOLD:
                self.required_movements['left'] = True
                movements_detected.append('left')
            
            # Check for right turn
            elif current_pose['yaw'] > avg_pose['yaw'] + YAW_THRESHOLD:
                self.required_movements['right'] = True
                movements_detected.append('right')
            
            # Check for up movement
            if current_pose['pitch'] < avg_pose['pitch'] - PITCH_THRESHOLD:
                self.required_movements['up'] = True
                movements_detected.append('up')
            
            # Check for down movement
            elif current_pose['pitch'] > avg_pose['pitch'] + PITCH_THRESHOLD:
                self.required_movements['down'] = True
                movements_detected.append('down')
        
        # Check if all required movements are completed
        all_movements_complete = all(self.required_movements.values())
        
        return {
            'movements_detected': movements_detected,
            'current_pose': current_pose,
            'required_movements': self.required_movements,
            'all_movements_complete': all_movements_complete,
            'yaw_threshold': YAW_THRESHOLD,
            'pitch_threshold': PITCH_THRESHOLD
        }
    
    def detect_motion(self, frame: np.ndarray) -> Dict:
        """
        Detect motion between frames for anti-spoofing.
        
        Args:
            frame: Input frame (BGR image)
            
        Returns:
            Dict containing motion detection results
        """
        if self.previous_frame is None:
            self.previous_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            return {
                'motion_detected': True,
                'motion_score': 0.0,
                'message': 'First frame, no motion to compare'
            }
        
        # Convert to grayscale
        current_gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        
        # Calculate frame difference
        frame_diff = cv2.absdiff(self.previous_frame, current_gray)
        motion_score = np.mean(frame_diff)
        
        # Store frame difference history
        self.frame_diffs.append(motion_score)
        if len(self.frame_diffs) > 30:
            self.frame_diffs.pop(0)
        
        # Update previous frame
        self.previous_frame = current_gray
        
        # Detect if there's sufficient motion
        motion_detected = motion_score > MOTION_THRESHOLD
        
        return {
            'motion_detected': motion_detected,
            'motion_score': motion_score,
            'avg_motion_score': np.mean(self.frame_diffs) if self.frame_diffs else 0.0,
            'motion_threshold': MOTION_THRESHOLD
        }
    
    def detect_screen_spoofing(self, frame: np.ndarray) -> Dict:
        """
        Detect screen replay attacks using color analysis and moiré pattern detection.
        
        Args:
            frame: Input frame (BGR image)
            
        Returns:
            Dict containing spoofing detection results
        """
        # Convert to HSV for color analysis
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        
        # Detect excessive blue tint (common in screens)
        blue_channel = hsv[:, :, 0]
        blue_mean = np.mean(blue_channel)
        
        # Detect moiré patterns using high-frequency analysis
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        laplacian = cv2.Laplacian(gray, cv2.CV_64F)
        high_freq_content = np.var(laplacian)
        
        # Screen replay typically has:
        # - Higher blue tint
        # - Lower high-frequency content (smoothed by screen)
        blue_tint_suspicious = blue_mean > 140
        low_detail_suspicious = high_freq_content < 50
        
        spoofing_detected = blue_tint_suspicious and low_detail_suspicious
        
        return {
            'spoofing_detected': spoofing_detected,
            'blue_mean': blue_mean,
            'high_freq_content': high_freq_content,
            'blue_tint_suspicious': blue_tint_suspicious,
            'low_detail_suspicious': low_detail_suspicious
        }
    
    def calculate_liveness_score(self, blink_result: Dict, 
                                  head_movement_result: Dict,
                                  motion_result: Dict,
                                  spoofing_result: Dict) -> Dict:
        """
        Calculate overall liveness score from all detection results.
        
        Args:
            blink_result: Blink detection result
            head_movement_result: Head movement detection result
            motion_result: Motion detection result
            spoofing_result: Spoofing detection result
            
        Returns:
            Dict containing overall liveness assessment
        """
        score = 0.0
        factors = []
        
        # Blink detection (weight: 0.4)
        if blink_result.get('total_blinks', 0) >= BLINK_REQUIRED_COUNT:
            score += 0.4
            factors.append('blink_detected')
        
        # Head movement (weight: 0.3)
        if head_movement_result.get('all_movements_complete', False):
            score += 0.3
            factors.append('head_movement_detected')
        
        # Motion detection (weight: 0.2)
        if motion_result.get('motion_detected', False):
            score += 0.2
            factors.append('motion_detected')
        
        # Anti-spoofing (weight: 0.1 - subtract if spoofing detected)
        if spoofing_result.get('spoofing_detected', False):
            score -= 0.5  # Heavy penalty for spoofing
            factors.append('spoofing_detected')
        
        # Ensure score is between 0 and 1
        score = max(0.0, min(1.0, score))
        
        liveness_verified = score >= LIVENESS_SCORE_THRESHOLD
        
        return {
            'liveness_score': score,
            'liveness_verified': liveness_verified,
            'threshold': LIVENESS_SCORE_THRESHOLD,
            'factors': factors,
            'blink_count': blink_result.get('total_blinks', 0),
            'required_blinks': BLINK_REQUIRED_COUNT,
            'head_movements': head_movement_result.get('required_movements', {}),
            'motion_score': motion_result.get('motion_score', 0.0),
            'spoofing_detected': spoofing_result.get('spoofing_detected', False)
        }
    
    def reset_state(self):
        """Reset all detection states for new verification session."""
        self.blink_counter = 0
        self.total_blinks = 0
        self.ear_history = []
        self.head_pose_history = []
        self.required_movements = {
            'left': False,
            'right': False,
            'up': False,
            'down': False
        }
        self.previous_frame = None
        self.frame_diffs = []
        self.motion_scores = []
        
        logger.info("LivenessDetector state reset")


def process_frame_sequence(frames: List[np.ndarray]) -> Dict:
    """
    Process a sequence of frames for liveness detection.
    
    Args:
        frames: List of frames (BGR images)
        
    Returns:
        Dict containing comprehensive liveness analysis
    """
    detector = LivenessDetector()
    
    blink_results = []
    head_movement_results = []
    motion_results = []
    spoofing_results = []
    
    for frame in frames:
        # Run all detections
        blink_result = detector.detect_blink(frame)
        head_movement_result = detector.detect_head_movement(frame)
        motion_result = detector.detect_motion(frame)
        spoofing_result = detector.detect_screen_spoofing(frame)
        
        blink_results.append(blink_result)
        head_movement_results.append(head_movement_result)
        motion_results.append(motion_result)
        spoofing_results.append(spoofing_result)
    
    # Calculate final liveness score using last frame results
    final_blink = blink_results[-1] if blink_results else {}
    final_head = head_movement_results[-1] if head_movement_results else {}
    final_motion = motion_results[-1] if motion_results else {}
    final_spoofing = spoofing_results[-1] if spoofing_results else {}
    
    liveness_score = detector.calculate_liveness_score(
        final_blink, final_head, final_motion, final_spoofing
    )
    
    return {
        'liveness_assessment': liveness_score,
        'blink_analysis': {
            'total_blinks': final_blink.get('total_blinks', 0),
            'ear_history': [b['ear'] for b in blink_results if 'ear' in b]
        },
        'head_movement_analysis': {
            'movements_detected': final_head.get('movements_detected', []),
            'required_movements': final_head.get('required_movements', {}),
            'pose_history': [h['current_pose'] for h in head_movement_results if h.get('current_pose')]
        },
        'motion_analysis': {
            'motion_scores': [m['motion_score'] for m in motion_results],
            'avg_motion_score': np.mean([m['motion_score'] for m in motion_results]) if motion_results else 0.0
        },
        'spoofing_analysis': {
            'spoofing_detected': final_spoofing.get('spoofing_detected', False),
            'blue_tint_analysis': [s['blue_mean'] for s in spoofing_results],
            'detail_analysis': [s['high_freq_content'] for s in spoofing_results]
        },
        'frames_processed': len(frames)
    }
