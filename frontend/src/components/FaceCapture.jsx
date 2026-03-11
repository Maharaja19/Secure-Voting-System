import { useState, useCallback, useRef } from 'react';
import Webcam from 'react-webcam';
import { Camera, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const FaceCapture = ({ onCapture, isLoading, error }) => {
    const [hasFace, setHasFace] = useState(false);
    const [facingMode, setFacingMode] = useState('user');
    const webcamRef = useRef(null);
    const canvasRef = useRef(null);
    const videoConstraints = {
        facingMode: facingMode,
        width: { ideal: 1280 },
        height: { ideal: 720 }
    };

    const handleUserMedia = () => {
        console.log('Camera access granted');
        setHasFace(true);
    };

    const handleUserMediaError = (error) => {
        console.error('Camera error:', error);
        setHasFace(false);
    };

    const capturePhoto = useCallback(() => {
        if (!webcamRef.current) return null;
        
        const imageSrc = webcamRef.current.getScreenshot();
        return imageSrc;
    }, [webcamRef]);

    const handleCapture = () => {
        const imageSrc = capturePhoto();
        if (imageSrc) {
            onCapture(imageSrc);
        }
    };

    const handleRetry = () => {
        setHasFace(false);
        // Reset and retry camera access
        setTimeout(() => {
            setHasFace(true);
        }, 100);
    };

    const switchCamera = () => {
        setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
    };

    return (
        <div className={styles.faceCaptureContainer}>
            <AnimatePresence mode="wait">
                {!hasFace ? (
                    <motion.div
                        key="no-camera"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className={styles.cameraPermission}
                    >
                        <Camera size={64} color="#3b82f6" />
                        <h3 style={{ marginTop: '1rem', marginBottom: '0.5rem' }}>
                            Camera Access Required
                        </h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                            Please allow camera access to verify your identity
                        </p>
                        <button
                            onClick={handleRetry}
                            className="btn btn-primary"
                            disabled={isLoading}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '0 auto' }}
                        >
                            <RefreshCw size={18} className={isLoading ? 'spin-slow' : ''} />
                            {isLoading ? 'Requesting Access...' : 'Enable Camera'}
                        </button>
                    </motion.div>
                ) : (
                    <motion.div
                        key="camera-active"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className={styles.webcamWrapper}
                    >
                        <div className={styles.webcamFrame}>
                            <Webcam
                                ref={webcamRef}
                                audio={false}
                                screenshotFormat="image/jpeg"
                                videoConstraints={videoConstraints}
                                onUserMedia={handleUserMedia}
                                onUserMediaError={handleUserMediaError}
                                className={styles.webcam}
                                mirrored={true}
                            />
                            
                            {/* Overlay guide for face positioning */}
                            <div className={styles.faceGuideOverlay}>
                                <div className={styles.faceOval}></div>
                            </div>
                        </div>

                        {/* Instructions */}
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.5 }}
                            className={styles.instructionsCard}
                        >
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                <AlertCircle size={20} color="#f59e0b" style={{ flexShrink: 0, marginTop: '2px' }} />
                                <div>
                                    <h4 style={{ margin: '0 0 4px 0', fontSize: '0.95rem' }}>
                                        Position Your Face
                                    </h4>
                                    <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                        <li>Ensure good lighting on your face</li>
                                        <li>Look directly at the camera</li>
                                        <li>Remove glasses or face coverings</li>
                                        <li>Keep a neutral expression</li>
                                    </ul>
                                </div>
                            </div>
                        </motion.div>

                        {/* Action Buttons */}
                        <div className={styles.captureActions}>
                            <button
                                type="button"
                                onClick={switchCamera}
                                className="btn btn-secondary"
                                disabled={isLoading}
                                style={{ marginRight: 'auto' }}
                            >
                                Switch Camera
                            </button>
                            
                            <button
                                type="button"
                                onClick={handleCapture}
                                className="btn btn-primary btn-large"
                                disabled={isLoading}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                <Camera size={18} />
                                {isLoading ? 'Verifying...' : 'Verify Face'}
                            </button>
                        </div>

                        {/* Error Display */}
                        {error && (
                            <motion.div
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={styles.errorCard}
                            >
                                <AlertCircle size={20} color="#ef4444" style={{ marginRight: '8px' }} />
                                <span>{error}</span>
                            </motion.div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Hidden canvas for image processing */}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
        </div>
    );
};

export default FaceCapture;
