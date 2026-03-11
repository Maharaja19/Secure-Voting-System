import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Shield, CheckCircle, AlertTriangle, Camera } from 'lucide-react';
import { motion } from 'framer-motion';
import FaceCapture from '../components/FaceCapture';
import api from '../services/api';
import styles from '../styles/Auth.module.css';

const FaceVerification = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [verificationStatus, setVerificationStatus] = useState(null);

    useEffect(() => {
        // Check if user is authenticated and is a student
        if (!user || user.role !== 'student') {
            navigate('/login/student');
            return;
        }

        // Check face verification status on mount
        checkStatus();
    }, [user, navigate]);

    const checkStatus = async () => {
        try {
            const response = await api.get('/face/status');
            const data = response.data;

            setVerificationStatus(data);

            // If already verified and session is valid, redirect to dashboard
            if (data.faceVerified && data.sessionValid) {
                toast.success('Face already verified');
                navigate('/dashboard/student');
            }

            // If no face encoding, show error
            if (!data.hasFaceEncoding) {
                setError('Face encoding not found. Please contact administrator.');
            }
        } catch (error) {
            console.error('Error checking face status:', error);
            toast.error('Failed to check verification status');
        }
    };

    const handleFaceCapture = async (imageData) => {
        setIsLoading(true);
        setError(null);

        try {
            // Send captured image to backend for verification
            const response = await api.post('/face/verify', {
                capturedImage: imageData
            });

            const { verified, message, confidence } = response.data;

            if (verified) {
                setSuccess(true);
                toast.success('Face verified successfully!');
                
                // Show success message briefly then redirect
                setTimeout(() => {
                    navigate('/dashboard/student');
                }, 2000);
            } else {
                setError(message || 'Face verification failed');
                toast.error(message || 'Face does not match');
            }
        } catch (error) {
            console.error('Face verification error:', error);
            const errorMessage = error.response?.data?.message || 'Verification failed. Please try again.';
            setError(errorMessage);
            toast.error(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSkip = () => {
        // Skip face verification and go to dashboard (view-only mode if already voted)
        toast.info('Skipping face verification - view-only mode');
        navigate('/dashboard/student');
    };

    if (verificationStatus && !verificationStatus.hasFaceEncoding) {
        return (
            <div className={styles.page}>
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={styles.container}
                >
                    <div className={styles.header}>
                        <div className={styles.logoCircle} style={{ background: '#ef4444' }}>
                            <AlertTriangle size={32} />
                        </div>
                        <h1>Face Encoding Not Found</h1>
                        <p className={styles.subtitle}>
                            Your face has not been registered in the system
                        </p>
                    </div>

                    <div className={styles.errorCard} style={{ marginBottom: '1.5rem' }}>
                        <AlertTriangle size={20} style={{ marginRight: '8px' }} />
                        <span>Please contact your administrator to register your face before voting.</span>
                    </div>

                    <button
                        onClick={() => navigate('/login/student')}
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                    >
                        Back to Login
                    </button>
                </motion.div>
            </div>
        );
    }

    if (success) {
        return (
            <div className={styles.page}>
                <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={styles.container}
                >
                    <div className={styles.verificationSuccess}>
                        <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: 'spring', stiffness: 300 }}
                            style={{
                                width: '80px',
                                height: '80px',
                                background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 1.5rem auto'
                            }}
                        >
                            <CheckCircle size={40} color="white" />
                        </motion.div>
                        <h1 style={{ marginBottom: '0.5rem' }}>Face Verified!</h1>
                        <p style={{ color: 'var(--text-secondary)' }}>
                            Your identity has been successfully verified
                        </p>
                        <div className={styles.successCard} style={{ marginTop: '1.5rem' }}>
                            <Shield size={20} style={{ marginRight: '8px' }} />
                            <span>Redirecting to dashboard...</span>
                        </div>
                    </div>
                </motion.div>
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={styles.container}
            >
                <div className={styles.header}>
                    <div className={styles.logoCircle}>
                        <Camera size={32} />
                    </div>
                    <h1>Face Verification</h1>
                    <p className={styles.subtitle}>
                        Verify your identity to proceed with voting
                    </p>
                </div>

                <div className={styles.infoBox} style={{ 
                    background: '#eff6ff', 
                    border: '1px solid #bfdbfe', 
                    color: '#1e40af',
                    padding: '12px', 
                    borderRadius: '8px', 
                    marginBottom: '1.5rem',
                    fontSize: '0.9rem'
                }}>
                    <p style={{ margin: '0 0 8px 0', fontWeight: 600 }}>
                        🔒 Secure Identity Verification
                    </p>
                    <p style={{ margin: 0, opacity: 0.9 }}>
                        This additional security step ensures that only registered students can vote. Your face data is encrypted and never stored.
                    </p>
                </div>

                <FaceCapture
                    onCapture={handleFaceCapture}
                    isLoading={isLoading}
                    error={error}
                />

                <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
                    <button
                        onClick={handleSkip}
                        className="btn btn-secondary"
                        disabled={isLoading}
                        style={{ fontSize: '0.875rem' }}
                    >
                        Skip for Now (View-Only Mode)
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

export default FaceVerification;
