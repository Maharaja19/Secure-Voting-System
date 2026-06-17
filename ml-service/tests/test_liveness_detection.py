"""
Unit Tests for Liveness Detection Module
Tests blink detection, head movement verification, and anti-spoofing measures.
"""

import unittest
import numpy as np
import cv2
from liveness_detection import LivenessDetector, process_frame_sequence
import os


class TestLivenessDetector(unittest.TestCase):
    """Test cases for LivenessDetector class."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.detector = LivenessDetector()
        
    def test_initialization(self):
        """Test that LivenessDetector initializes correctly."""
        self.assertIsNotNone(self.detector.mp_face_mesh)
        self.assertIsNotNone(self.detector.face_mesh)
        self.assertEqual(self.detector.blink_counter, 0)
        self.assertEqual(self.detector.total_blinks, 0)
        
    def test_calculate_ear(self):
        """Test Eye Aspect Ratio calculation."""
        # Create mock eye landmarks
        eye_landmarks = np.array([
            [0.0, 0.0],  # Left corner
            [0.0, 0.5],  # Top
            [0.25, 0.5], # Top right
            [0.5, 0.0],  # Right corner
            [0.25, 0.0], # Bottom right
            [0.0, 0.0]   # Bottom left
        ])
        
        ear = self.detector.calculate_ear(eye_landmarks)
        self.assertGreater(ear, 0)
        self.assertLessEqual(ear, 1)
        
    def test_ear_closed_eye(self):
        """Test EAR for closed eye (blink)."""
        # Closed eye landmarks (vertical distance is small)
        eye_landmarks = np.array([
            [0.0, 0.0],
            [0.0, 0.1],  # Very small vertical distance
            [0.25, 0.1],
            [0.5, 0.0],
            [0.25, 0.0],
            [0.0, 0.0]
        ])
        
        ear = self.detector.calculate_ear(eye_landmarks)
        # Should be low for closed eye
        self.assertLess(ear, 0.3)
        
    def test_ear_open_eye(self):
        """Test EAR for open eye."""
        # Open eye landmarks (normal vertical distance)
        eye_landmarks = np.array([
            [0.0, 0.0],
            [0.0, 0.5],  # Normal vertical distance
            [0.25, 0.5],
            [0.5, 0.0],
            [0.25, 0.0],
            [0.0, 0.0]
        ])
        
        ear = self.detector.calculate_ear(eye_landmarks)
        # Should be higher for open eye
        self.assertGreater(ear, 0.2)
        
    def test_get_eye_landmarks(self):
        """Test extraction of eye landmarks from face mesh."""
        # Create mock face landmarks
        class MockLandmark:
            def __init__(self, x, y):
                self.x = x
                self.y = y
        
        landmarks = [MockLandmark(i * 0.01, i * 0.01) for i in range(478)]
        
        left_eye, right_eye = self.detector.get_eye_landmarks(landmarks)
        
        self.assertEqual(left_eye.shape, (6, 2))
        self.assertEqual(right_eye.shape, (6, 2))
        
    def test_detect_blink_no_face(self):
        """Test blink detection with no face."""
        # Create blank frame
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        
        result = self.detector.detect_blink(frame)
        
        self.assertFalse(result['blink_detected'])
        self.assertEqual(result['ear'], 0.0)
        self.assertIn('No face detected', result['message'])
        
    def test_detect_head_movement_no_face(self):
        """Test head movement detection with no face."""
        # Create blank frame
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        
        result = self.detector.detect_head_movement(frame)
        
        self.assertEqual(result['movements_detected'], [])
        self.assertIsNone(result['current_pose'])
        self.assertIn('No face detected', result['message'])
        
    def test_detect_motion_no_previous_frame(self):
        """Test motion detection with no previous frame."""
        # Create frame
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        
        result = self.detector.detect_motion(frame)
        
        self.assertTrue(result['motion_detected'])
        self.assertEqual(result['motion_score'], 0.0)
        
    def test_detect_motion_with_movement(self):
        """Test motion detection with actual movement."""
        # First frame
        frame1 = np.zeros((480, 640, 3), dtype=np.uint8)
        self.detector.detect_motion(frame1)
        
        # Second frame with some changes
        frame2 = np.ones((480, 640, 3), dtype=np.uint8) * 255
        result = self.detector.detect_motion(frame2)
        
        self.assertTrue(result['motion_detected'])
        self.assertGreater(result['motion_score'], 0)
        
    def test_detect_screen_spoofing_blank_frame(self):
        """Test screen spoofing detection with blank frame."""
        # Create blank frame
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        
        result = self.detector.detect_screen_spoofing(frame)
        
        # Should not detect spoofing for blank frame
        self.assertFalse(result['spoofing_detected'])
        self.assertIsNotNone(result['blue_mean'])
        self.assertIsNotNone(result['high_freq_content'])
        
    def test_calculate_liveness_score_no_blink(self):
        """Test liveness score calculation with no blink."""
        blink_result = {'total_blinks': 0}
        head_result = {'all_movements_complete': False, 'required_movements': {}}
        motion_result = {'motion_detected': True}
        spoofing_result = {'spoofing_detected': False}
        
        score = self.detector.calculate_liveness_score(
            blink_result, head_result, motion_result, spoofing_result
        )
        
        # Score should be low without blink
        self.assertLess(score['liveness_score'], 0.5)
        self.assertFalse(score['liveness_verified'])
        
    def test_calculate_liveness_score_with_blink(self):
        """Test liveness score calculation with blink."""
        blink_result = {'total_blinks': 2}
        head_result = {'all_movements_complete': False, 'required_movements': {}}
        motion_result = {'motion_detected': True}
        spoofing_result = {'spoofing_detected': False}
        
        score = self.detector.calculate_liveness_score(
            blink_result, head_result, motion_result, spoofing_result
        )
        
        # Score should be higher with blink
        self.assertGreater(score['liveness_score'], 0.4)
        
    def test_calculate_liveness_score_with_spoofing(self):
        """Test liveness score calculation with spoofing detected."""
        blink_result = {'total_blinks': 2}
        head_result = {'all_movements_complete': False, 'required_movements': {}}
        motion_result = {'motion_detected': True}
        spoofing_result = {'spoofing_detected': True}  # Spoofing detected
        
        score = self.detector.calculate_liveness_score(
            blink_result, head_result, motion_result, spoofing_result
        )
        
        # Score should be penalized heavily for spoofing
        self.assertLess(score['liveness_score'], 0.5)
        self.assertTrue(score['spoofing_detected'])
        
    def test_reset_state(self):
        """Test state reset functionality."""
        # Modify state
        self.detector.blink_counter = 5
        self.detector.total_blinks = 3
        self.detector.ear_history = [0.1, 0.2, 0.3]
        
        # Reset
        self.detector.reset_state()
        
        # Check all state is reset
        self.assertEqual(self.detector.blink_counter, 0)
        self.assertEqual(self.detector.total_blinks, 0)
        self.assertEqual(len(self.detector.ear_history), 0)


class TestProcessFrameSequence(unittest.TestCase):
    """Test cases for process_frame_sequence function."""
    
    def test_empty_frame_sequence(self):
        """Test processing empty frame sequence."""
        result = process_frame_sequence([])
        
        self.assertIsNotNone(result)
        self.assertIsNotNone(result['liveness_assessment'])
        
    def test_single_frame_sequence(self):
        """Test processing single frame."""
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        result = process_frame_sequence([frame])
        
        self.assertEqual(result['frames_processed'], 1)
        
    def test_multiple_frame_sequence(self):
        """Test processing multiple frames."""
        frames = [np.zeros((480, 640, 3), dtype=np.uint8) for _ in range(10)]
        result = process_frame_sequence(frames)
        
        self.assertEqual(result['frames_processed'], 10)
        self.assertIsNotNone(result['liveness_assessment'])
        self.assertIsNotNone(result['blink_analysis'])
        self.assertIsNotNone(result['head_movement_analysis'])
        self.assertIsNotNone(result['motion_analysis'])


class TestIntegration(unittest.TestCase):
    """Integration tests for liveness detection."""
    
    def test_full_liveness_check(self):
        """Test complete liveness check process."""
        detector = LivenessDetector()
        
        # Create a sequence of frames (in real scenario, these would be actual webcam frames)
        frames = [np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8) for _ in range(10)]
        
        # Process frames
        result = process_frame_sequence(frames)
        
        # Check result structure
        self.assertIn('liveness_assessment', result)
        self.assertIn('blink_analysis', result)
        self.assertIn('head_movement_analysis', result)
        self.assertIn('motion_analysis', result)
        self.assertIn('spoofing_analysis', result)
        self.assertIn('frames_processed', result)
        
    def test_liveness_threshold(self):
        """Test that liveness threshold is enforced."""
        from liveness_detection import LIVENESS_SCORE_THRESHOLD
        
        # Threshold should be between 0 and 1
        self.assertGreater(LIVENESS_SCORE_THRESHOLD, 0)
        self.assertLess(LIVENESS_SCORE_THRESHOLD, 1)


if __name__ == '__main__':
    unittest.main()
