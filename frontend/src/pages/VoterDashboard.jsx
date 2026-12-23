import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { toast } from 'react-toastify';
import { Clock, CheckCircle, AlertTriangle, Send, BarChart2, ShieldCheck, Lock, Camera, UserCheck, Scan } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import Webcam from 'react-webcam';
import styles from '../styles/VoterDashboard.module.css';
import CountdownTimer from '../components/CountdownTimer';
import RealTimeClock from '../components/RealTimeClock';
import OtpCountdown from '../components/OtpCountdown';
import FaceVerificationCountdown from '../components/FaceVerificationCountdown';
import useElectionStatus from '../hooks/useElectionStatus';
import { formatISTDateTime } from '../utils/timeUtilsFrontend';
import ElectionTimeline from '../components/ElectionTimeline';

const VoterDashboard = () => {
    const { user, logout, updateUser } = useAuth();
    const [election, setElection] = useState(null);
    const [voterProfile, setVoterProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [profileLoading, setProfileLoading] = useState(true);
    const [selectedVotes, setSelectedVotes] = useState({});
    const [otp, setOtp] = useState('');
    const [voting, setVoting] = useState(false);
    const [showOtpDisplay, setShowOtpDisplay] = useState(true);
    const [voteSuccess, setVoteSuccess] = useState(false);
    const [faceExpired, setFaceExpired] = useState(false);

    // Active election wizard steps
    // OTP is verified at login (OTP-first), so the wizard starts at face verification.
    const [wizardStep, setWizardStep] = useState(2);
    
    // Webcam controls for enrollment and verification
    const webcamRef = useRef(null);
    const [cameraReady, setCameraReady] = useState(false);
    
    // Self-enrollment states
    const [enrolling, setEnrolling] = useState(false);
    const [enrollCountdown, setEnrollCountdown] = useState(null);
    
    // Biometric verification states
    const [verifyingFace, setVerifyingFace] = useState(false);
    const [verifyCountdown] = useState(null);
    const [livenessInstruction, setLivenessInstruction] = useState(null);
    const [verificationAttempts, setVerificationAttempts] = useState(0);

    // Check if user has already voted (view-only mode)
    const alreadyVoted = user?.alreadyVoted || user?.allowViewOnly || false;
    const navigate = useNavigate();

    // ── Profile fetch ────────────────────────────────────────────────────────
    const fetchVoterProfile = useCallback(async () => {
        try {
            const { data } = await api.get('/voter/profile');
            setVoterProfile(data);
            // Sync with auth context
            updateUser({
                faceRegistered: data.faceRegistered,
                faceRegisteredAt: data.faceRegisteredAt
            });
        } catch (error) {
            console.error('Failed to fetch voter profile:', error);
            toast.error('Could not load voter registration details');
        } finally {
            setProfileLoading(false);
        }
    }, [updateUser]);

    // ── Server fetch ──────────────────────────────────────────────────────────
    const fetchElectionStatus = useCallback(async () => {
        try {
            const { data } = await api.get(`/election/${user.electionId}/status`);
            setElection({
                ...data,
                electionName: data.electionName,
                posts: data.posts,
                status: data.status, // Use server's status
            });
        } catch (error) {
            console.error('Failed to fetch status', error);
            toast.error('Could not load election details');
        } finally {
            if (loading) setLoading(false);
        }
    }, [user?.electionId, loading]);

    useEffect(() => {
        if (user?.electionId) {
            fetchVoterProfile();
            fetchElectionStatus();
        }
    }, [user?.electionId]);

    // Periodic status refresh to ensure frontend syncs with backend
    useEffect(() => {
        if (!user?.electionId) return;

        // Refresh every 10 seconds to catch status changes
        const refreshInterval = setInterval(() => {
            fetchElectionStatus();
        }, 10000);

        return () => clearInterval(refreshInterval);
    }, [user?.electionId, fetchElectionStatus]);

    // ── Phase 3: Real-time status via hook (1-second client-side) ────────────
    const { status: electionStatus, isTransitioning } = useElectionStatus(
        election?.startTime,
        election?.endTime,
        election?.resultTime,
        {
            enabled: !!election,
            onStatusChange: (newStatus, prevStatus) => {
                console.log(`[VoterDashboard] Client-side Status: ${prevStatus} → ${newStatus}`);
                fetchElectionStatus();
            },
        }
    );

    // Use server's status for all UI logic (authoritative source)
    const serverStatus = election?.status || 'UNKNOWN';

    // Auto-redirect to results page when results are published
    useEffect(() => {
        if (serverStatus === 'RESULT_PUBLISHED') {
            navigate(`/election/${user.electionId}/results`);
        }
    }, [serverStatus, user?.electionId, navigate]);

    // ── Enrollment camera handler ─────────────────────────────────────────────
    const handleEnrollFace = () => {
        if (enrolling) return;
        setEnrolling(true);
        let count = 3;
        setEnrollCountdown(count);

        const timer = setInterval(() => {
            count -= 1;
            setEnrollCountdown(count);
            if (count === 0) {
                clearInterval(timer);
                setEnrollCountdown(null);
                captureEnrollment();
            }
        }, 1000);
    };

    const captureEnrollment = async () => {
        if (!webcamRef.current) {
            toast.error('Camera not ready. Please verify permissions.');
            setEnrolling(false);
            return;
        }

        const imageSrc = webcamRef.current.getScreenshot();
        if (!imageSrc) {
            toast.error('Could not capture frame. Try again.');
            setEnrolling(false);
            return;
        }

        try {
            const { data } = await api.post('/face/enroll', { capturedImage: imageSrc });
            toast.success('Face profile registered successfully!');
            
            setVoterProfile(prev => ({
                ...prev,
                faceRegistered: true,
                faceRegisteredAt: data.faceRegisteredAt
            }));
            updateUser({
                faceRegistered: true,
                faceRegisteredAt: data.faceRegisteredAt
            });
        } catch (error) {
            console.error('Face enrollment failed:', error);
            toast.error(error.response?.data?.message || 'Face registration failed. Please capture clearly.');
        } finally {
            setEnrolling(false);
        }
    };

    // ── Verification camera handler ───────────────────────────────────────────
    // Challenge-response liveness: the server issues a random action sequence;
    // frames are captured while the voter follows each instruction.
    const handleVerifyFace = async () => {
        if (verifyingFace) return;
        if (!webcamRef.current) {
            toast.error('Camera not ready.');
            return;
        }
        setVerifyingFace(true);
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        try {
            const { data: challenge } = await api.post('/face/liveness-challenge');
            const frames = [];
            const capture = () => {
                const frame = webcamRef.current && webcamRef.current.getScreenshot({ width: 320, height: 240 });
                if (frame) frames.push(frame);
            };

            setLivenessInstruction('Look straight at the camera');
            for (let i = 0; i < 4; i++) { capture(); await sleep(200); }
            for (const instruction of challenge.instructions) {
                setLivenessInstruction(instruction);
                for (let i = 0; i < 8; i++) { capture(); await sleep(200); }
            }
            setLivenessInstruction('Processing…');

            const { data } = await api.post('/face/verify-with-liveness', {
                challengeId: challenge.challengeId,
                capturedFrames: frames.slice(0, challenge.frames.max)
            });
            if (data.verified) {
                toast.success('Face verified successfully!');
                setWizardStep(3); // Progress to Ballot Casting
            } else {
                handleFailedVerifyAttempt(data.message || 'Verification failed. Please try again.');
            }
        } catch (error) {
            const errMsg = error.response?.data?.message || 'Verification failed. Please try again.';
            handleFailedVerifyAttempt(errMsg);
        } finally {
            setLivenessInstruction(null);
            setVerifyingFace(false);
        }
    };

    const handleFailedVerifyAttempt = (msg) => {
        const nextAttempts = verificationAttempts + 1;
        setVerificationAttempts(nextAttempts);
        if (nextAttempts >= 3) {
            toast.error('Too many failed verification attempts. Logging out…');
            logout();
        } else {
            toast.error(`${msg} (${3 - nextAttempts} attempt(s) remaining)`);
        }
    };

    // ── Voting handler ────────────────────────────────────────────────────────
    const handleVote = async (e) => {
        e.preventDefault();
        const selectedPosts = Object.keys(selectedVotes);
        if (selectedPosts.length === 0) {
            toast.warning('Please select at least one candidate');
            return;
        }

        // Real-time status check before voting
        try {
            const statusResponse = await api.get(`/election/${user.electionId}/status`);
            const currentStatus = statusResponse.data.status;

            if (currentStatus !== 'ACTIVE') {
                toast.error(`Election is ${currentStatus} — voting is not allowed right now.`);
                setVoting(false);
                fetchElectionStatus();
                return;
            }
        } catch (statusError) {
            console.error('Failed to check election status:', statusError);
            toast.error('Unable to verify election status. Please try again.');
            setVoting(false);
            return;
        }

        setVoting(true);
        try {
            const votes = selectedPosts.map(postName => ({
                post: postName,
                candidate: selectedVotes[postName],
            }));
            await api.post('/election/batch-vote', {
                electionId: user.electionId,
                votes,
            });
            setShowOtpDisplay(false);

            setVoteSuccess(true);
            confetti({
                particleCount: 150,
                spread: 60,
                origin: { y: 0.6 },
                colors: ['#22c55e', '#ffffff'],
            });

            setTimeout(() => { logout(); }, 3000);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Voting failed');
            setVoting(false);
        }
    };

    const handleViewResults = () => {
        navigate(`/election/${user.electionId}/results`);
    };

    // ── Loading / no election ─────────────────────────────────────────────────
    if (loading || profileLoading) return <div className="loadingContainer"><div className="loader"></div></div>;
    if (!election) return <div className="empty-state">Election not found.</div>;

    const isFaceRegistered = voterProfile?.faceRegistered || alreadyVoted;

    // ── Animation variants ────────────────────────────────────────────────────
    const containerVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { staggerChildren: 0.1 } },
    };
    const itemVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0 },
    };

    // ── Vote success screen ───────────────────────────────────────────────────
    if (voteSuccess) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.dashboard}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column' }}
            >
                <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    style={{ background: 'var(--card-bg)', padding: '3rem', borderRadius: '24px', textAlign: 'center', maxWidth: '500px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)' }}
                >
                    <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.2, type: 'spring' }}
                        style={{ margin: '0 auto 2rem auto', width: '80px', height: '80px', background: '#22c55e', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <CheckCircle size={40} color="white" />
                    </motion.div>
                    <h1 style={{ marginBottom: '1rem', fontWeight: 800 }}>Vote Recorded!</h1>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                        Your ballot has been securely encrypted and stored. Thank you for participating in the democratic process.
                    </p>
                    <div className="loader" style={{ margin: '0 auto' }}></div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '1rem' }}>Logging out securely…</p>
                </motion.div>
            </motion.div>
        );
    }

    // ── Main render ───────────────────────────────────────────────────────────
    return (
        <div className={styles.dashboard}>
            <Navbar role="voter" />

            <motion.div
                initial="hidden"
                animate="visible"
                variants={containerVariants}
                className={styles.container}
            >
                {!isFaceRegistered ? (
                    /* ── Face Registration Needed screen ────────────────────────── */
                    <div className={styles.profileStatusCard}>
                        <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            style={{ margin: '0 auto 1.5rem auto', width: '80px', height: '80px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                            <Camera size={40} />
                        </motion.div>
                        
                        <h2 style={{ fontWeight: 900, fontSize: '2rem', marginBottom: '0.5rem' }}>Biometric Profile Required</h2>
                        <div style={{ display: 'inline-block', background: '#fee2e2', color: '#dc2626', padding: '6px 16px', borderRadius: '99px', fontSize: '0.85rem', fontWeight: 850, textTransform: 'uppercase', marginBottom: '2rem' }}>
                            Face Registration Required
                        </div>

                        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', maxWidth: '500px', margin: '0 auto 2rem auto', fontSize: '1rem', lineHeight: '1.6' }}>
                            To participate in secure digital elections, you must enroll your biometric face profile first.
                            Your photo is processed locally to generate a secure embedding and is <strong>never stored as a raw image</strong>.
                        </p>

                        {voterProfile && (
                            <div className={styles.profileDetails}>
                                <div className={styles.profileDetailRow}>
                                    <span className={styles.profileDetailLabel}>Full Name</span>
                                    <span className={styles.profileDetailValue}>{voterProfile.name}</span>
                                </div>
                                <div className={styles.profileDetailRow}>
                                    <span className={styles.profileDetailLabel}>Email Address</span>
                                    <span className={styles.profileDetailValue}>{voterProfile.email}</span>
                                </div>
                                <div className={styles.profileDetailRow}>
                                    <span className={styles.profileDetailLabel}>Roll Number</span>
                                    <span className={styles.profileDetailValue}>{voterProfile.rollNo}</span>
                                </div>
                            </div>
                        )}

                        <div className={styles.cameraContainer}>
                            <Webcam
                                ref={webcamRef}
                                audio={false}
                                screenshotFormat="image/jpeg"
                                videoConstraints={{ width: 640, height: 480, facingMode: 'user' }}
                                onUserMedia={() => setCameraReady(true)}
                                className={styles.webcam}
                            />
                            <div className={styles.cameraOverlay}>
                                <div className={`${styles.faceGuideOval} ${enrolling ? styles.faceGuideOvalActive : ''}`} />
                                {enrollCountdown !== null && (
                                    <div className={styles.countdownCircle}>{enrollCountdown}</div>
                                )}
                            </div>
                        </div>

                        <button
                            onClick={handleEnrollFace}
                            disabled={!cameraReady || enrolling}
                            className="btn btn-primary btn-large"
                            style={{ width: '100%', maxWidth: '350px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            <Camera size={18} /> {enrolling ? 'Capturing...' : 'Enroll Face Profile'}
                        </button>
                    </div>
                ) : (
                    /* ── Face Registered -> Standard dashboard flow ────────────────── */
                    <>
                        {/* Title + Clock */}
                        <motion.div variants={itemVariants} className={styles.titleSection}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.25rem', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                <span>🏢</span> {typeof election.organization === 'string' ? election.organization : (election.organization?.name || election.organizationName || 'Secure Voting Platform')}
                            </div>
                            <h1 className={styles.pageTitle}>{election.electionName}</h1>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                                <RealTimeClock variant="compact" showSeconds={true} label="Now" />

                                <motion.div
                                    key={serverStatus}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className={`${styles.statusBadge} ${serverStatus === 'ACTIVE' ? styles.statusOngoing : styles.statusOther}`}
                                >
                                    {serverStatus === 'ACTIVE' ? <CheckCircle size={18} /> : <Clock size={18} />}
                                    {serverStatus}
                                    {isTransitioning && (
                                        <span style={{ fontSize: '0.6rem', marginLeft: '0.3rem', opacity: 0.7 }}>↻</span>
                                    )}
                                </motion.div>
                            </div>
                        </motion.div>

                        {/* Election Timeline */}
                        <motion.div variants={itemVariants}>
                            <ElectionTimeline 
                                role="voter"
                                currentStatus={serverStatus}
                                startTime={election.startTime}
                                endTime={election.endTime}
                                resultTime={election.resultTime}
                            />
                        </motion.div>

                        {serverStatus === 'ACTIVE' && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
                                <CountdownTimer
                                    targetDate={election.endTime}
                                    phase="during"
                                    onComplete={fetchElectionStatus}
                                />
                            </div>
                        )}

                        {/* Face verification session expiry (Phase 6) */}
                        {!alreadyVoted && serverStatus === 'ACTIVE' && wizardStep === 3 && !faceExpired && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.5rem' }}
                            >
                                <FaceVerificationCountdown
                                    electionId={String(user.electionId)}
                                    onExpire={() => {
                                        setFaceExpired(true);
                                        setWizardStep(2); // Kick back to Face Verification!
                                        toast.warning('Face verification session expired. Please re-verify to continue voting.');
                                    }}
                                />
                            </motion.div>
                        )}

                        {/* LIVE election UI */}
                        {serverStatus === 'ACTIVE' ? (
                            <div>
                                {alreadyVoted ? (
                                    /* ── Already Voted View-Only Layout ────────────────────────── */
                                    <div className={styles.votingLayout}>
                                        <motion.div variants={itemVariants}>
                                            {election.posts?.map((post, idx) => (
                                                <div key={idx} className={styles.postCard}>
                                                    <h3 className={styles.postTitle}>{post.postName}</h3>
                                                    <div className={styles.candidatesGrid}>
                                                        {post.candidates.map((candidate, cIdx) => (
                                                            <div
                                                                key={cIdx}
                                                                className={styles.candidateOption}
                                                                style={{ cursor: 'default' }}
                                                            >
                                                                <div className={styles.candidateName}>{candidate.name}</div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </motion.div>

                                        <motion.div variants={itemVariants} className={styles.votingSidebar}>
                                            <h3 style={{ fontWeight: 800, marginBottom: '1.5rem' }}>Ballot Review</h3>
                                            <div className={styles.warningBox}>
                                                <CheckCircle size={18} />
                                                <span>You have already successfully cast your ballot in this election.</span>
                                            </div>
                                        </motion.div>
                                    </div>
                                ) : (
                                    /* ── Active Sequential Wizard Flow ─────────────────────────── */
                                    <div>
                                        <div className={styles.wizardProgress}>
                                            <div className={`${styles.wizardStep} ${wizardStep === 1 ? styles.wizardStepActive : ''} ${wizardStep > 1 ? styles.wizardStepCompleted : ''}`}>
                                                <div className={styles.wizardStepCircle}>
                                                    {wizardStep > 1 ? '✓' : '1'}
                                                </div>
                                                <div className={styles.wizardStepLabel}>OTP Verification</div>
                                            </div>
                                            <div className={`${styles.wizardStep} ${wizardStep === 2 ? styles.wizardStepActive : ''} ${wizardStep > 2 ? styles.wizardStepCompleted : ''}`}>
                                                <div className={styles.wizardStepCircle}>
                                                    {wizardStep > 2 ? '✓' : '2'}
                                                </div>
                                                <div className={styles.wizardStepLabel}>Face Verification</div>
                                            </div>
                                            <div className={`${styles.wizardStep} ${wizardStep === 3 ? styles.wizardStepActive : ''}`}>
                                                <div className={styles.wizardStepCircle}>3</div>
                                                <div className={styles.wizardStepLabel}>Cast Ballot</div>
                                            </div>
                                        </div>

                                        <AnimatePresence mode="wait">
                                            {wizardStep === 1 && (
                                                <motion.div
                                                    key="step-otp"
                                                    initial={{ opacity: 0, x: -20 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    exit={{ opacity: 0, x: 20 }}
                                                    className={styles.wizardCard}
                                                >
                                                    <h2 className={styles.wizardCardTitle}>Verify Your OTP</h2>
                                                    <p className={styles.wizardCardSubtitle}>Enter the 6-digit code sent to your email to begin identity verification.</p>
                                                    
                                                    <div style={{ marginBottom: '1.5rem' }}>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={otp}
                                                            onChange={e => setOtp(e.target.value)}
                                                            placeholder="Enter 6-digit OTP"
                                                            maxLength={6}
                                                            style={{
                                                                textAlign: 'center',
                                                                fontSize: '1.5rem',
                                                                letterSpacing: '0.3rem',
                                                                width: '100%',
                                                                fontWeight: 700
                                                            }}
                                                        />
                                                    </div>

                                                    {showOtpDisplay && (
                                                        <div style={{ marginBottom: '1.5rem' }}>
                                                            <OtpCountdown
                                                                electionId={String(user.electionId)}
                                                                onExpire={() => {
                                                                    toast.error('Your OTP has expired. Logging out…');
                                                                    setTimeout(() => logout(), 2000);
                                                                }}
                                                            />
                                                        </div>
                                                    )}

                                                    <button
                                                        onClick={async () => {
                                                            if (otp.length !== 6) {
                                                                toast.warning('Please enter a 6-digit OTP');
                                                                return;
                                                            }
                                                            try {
                                                                const { data } = await api.post('/election/verify-otp', {
                                                                    otp,
                                                                    electionId: user.electionId
                                                                });
                                                                if (data.valid) {
                                                                    toast.success('OTP verified successfully!');
                                                                    setWizardStep(2);
                                                                }
                                                            } catch (error) {
                                                                toast.error(error.response?.data?.message || 'OTP verification failed. Please try again.');
                                                            }
                                                        }}
                                                        className="btn btn-primary btn-large"
                                                        style={{ width: '100%' }}
                                                    >
                                                        Verify OTP &amp; Proceed →
                                                    </button>
                                                </motion.div>
                                            )}

                                            {wizardStep === 2 && (
                                                <motion.div
                                                    key="step-face"
                                                    initial={{ opacity: 0, x: -20 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    exit={{ opacity: 0, x: 20 }}
                                                    className={styles.wizardCard}
                                                >
                                                    <h2 className={styles.wizardCardTitle}>Face Verification</h2>
                                                    <p className={styles.wizardCardSubtitle}>Align your face with the guide below and start capture to verify your identity.</p>
                                                    
                                                    <div className={styles.cameraContainer}>
                                                        <Webcam
                                                            ref={webcamRef}
                                                            audio={false}
                                                            screenshotFormat="image/jpeg"
                                                            videoConstraints={{ width: 640, height: 480, facingMode: 'user' }}
                                                            onUserMedia={() => setCameraReady(true)}
                                                            className={styles.webcam}
                                                        />
                                                        <div className={styles.cameraOverlay}>
                                                            <div className={`${styles.faceGuideOval} ${verifyingFace ? styles.faceGuideOvalActive : ''}`} />
                                                            {verifyCountdown !== null && (
                                                                <div className={styles.countdownCircle}>{verifyCountdown}</div>
                                                            )}
                                                            {livenessInstruction && (
                                                                <div className={styles.countdownCircle} style={{ width: 'auto', height: 'auto', padding: '0.75rem 1rem', borderRadius: '12px', fontSize: '1rem', maxWidth: '90%' }}>
                                                                    {livenessInstruction}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <button
                                                        onClick={handleVerifyFace}
                                                        disabled={!cameraReady || verifyingFace}
                                                        className="btn btn-primary btn-large"
                                                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                                                    >
                                                        <Camera size={18} /> {verifyingFace ? 'Verifying...' : 'Verify My Face'}
                                                    </button>
                                                </motion.div>
                                            )}

                                            {wizardStep === 3 && (
                                                <motion.div
                                                    key="step-ballot"
                                                    initial={{ opacity: 0, x: -20 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    className={styles.votingLayout}
                                                >
                                                    <div>
                                                        {election.posts?.map((post, idx) => (
                                                            <div key={idx} className={styles.postCard}>
                                                                <h3 className={styles.postTitle}>{post.postName}</h3>
                                                                <div className={styles.candidatesGrid}>
                                                                    {post.candidates.map((candidate, cIdx) => {
                                                                        const isSelected = selectedVotes[post.postName] === candidate.name;
                                                                        return (
                                                                            <motion.div
                                                                                key={cIdx}
                                                                                whileHover={{ y: -5 }}
                                                                                whileTap={{ scale: 0.98 }}
                                                                                onClick={() => {
                                                                                    setSelectedVotes(prev => ({ ...prev, [post.postName]: candidate.name }));
                                                                                }}
                                                                                className={`${styles.candidateOption} ${isSelected ? styles.candidateSelected : ''}`}
                                                                                layout
                                                                            >
                                                                                <div className={styles.candidateName}>{candidate.name}</div>
                                                                                <AnimatePresence>
                                                                                    {isSelected && (
                                                                                        <motion.div
                                                                                            initial={{ opacity: 0, y: 5 }}
                                                                                            animate={{ opacity: 1, y: 0 }}
                                                                                            className={styles.selectedLabel}
                                                                                        >
                                                                                            Confirmed Choice
                                                                                        </motion.div>
                                                                                    )}
                                                                                </AnimatePresence>
                                                                            </motion.div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    <div className={styles.votingSidebar}>
                                                        <h3 style={{ fontWeight: 800, marginBottom: '1.5rem', letterSpacing: '-0.02em' }}>Final Review</h3>

                                                        {Object.keys(selectedVotes).length === 0 ? (
                                                            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem 1rem', background: 'var(--background)', borderRadius: '12px' }}>
                                                                Select candidates to prepare your ballot.
                                                            </div>
                                                        ) : (
                                                            <form onSubmit={handleVote}>
                                                                <div className={styles.confirmationBox}>
                                                                    {Object.entries(selectedVotes).map(([postName, candidateName]) => (
                                                                        <div key={postName} style={{ marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                                                                            <div style={{ fontWeight: 800, color: 'var(--primary)' }}>{candidateName}</div>
                                                                            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{postName}</div>
                                                                        </div>
                                                                    ))}
                                                                </div>

                                                                <div className={styles.warningBox}>
                                                                    <AlertTriangle size={18} />
                                                                    <span>Your vote is final and cannot be changed.</span>
                                                                </div>

                                                                <motion.button
                                                                    whileHover={!voting ? { scale: 1.02 } : {}}
                                                                    whileTap={!voting ? { scale: 0.98 } : {}}
                                                                    type="submit"
                                                                    className="btn btn-primary btn-large"
                                                                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                                                                    disabled={voting}
                                                                >
                                                                    {voting ? (
                                                                        <><Lock size={18} className="spin-slow" /> Submitting Ballot...</>
                                                                    ) : (
                                                                        <>Submit My Votes <Send size={18} /></>
                                                                    )}
                                                                </motion.button>
                                                            </form>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* ── Non-active states ─────────────────────────────────── */
                            <>
                                {serverStatus === 'UPCOMING' && (
                                    <motion.div variants={itemVariants} className={styles.inactiveCard} style={{ maxWidth: '800px', margin: '0 auto' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(99,102,241,0.1)', color: 'var(--primary)' }}>
                                                <Clock size={40} />
                                            </div>
                                            
                                            <div style={{ width: '100%' }}>
                                                <h2 style={{ fontWeight: 800, fontSize: '2rem', textAlign: 'center', marginBottom: '1.5rem' }}>Election Starts Soon</h2>
                                                
                                                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
                                                    {election.startTime && (
                                                        <CountdownTimer
                                                            targetDate={election.startTime}
                                                            phase="before"
                                                            onComplete={fetchElectionStatus}
                                                        />
                                                    )}
                                                </div>

                                                <div style={{ background: 'var(--background)', borderRadius: '16px', padding: '1.5rem', border: '1px solid var(--border)', marginBottom: '2rem', textAlign: 'left' }}>
                                                    <h3 style={{ fontWeight: 800, fontSize: '1.2rem', marginBottom: '1rem', color: 'var(--primary)', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>Voting Instructions</h3>
                                                    <ol style={{ paddingLeft: '1.25rem', lineHeight: '1.8', color: 'var(--text-secondary)', fontWeight: '500' }}>
                                                        <li>Log in with your college email.</li>
                                                        <li>Verify the OTP sent to your inbox.</li>
                                                        <li>Complete secure face verification.</li>
                                                        <li>Cast your vote securely.</li>
                                                    </ol>
                                                </div>

                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', padding: '1.5rem', border: '1px solid var(--border)' }}>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Starts At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.startTime)}</div>
                                                    </div>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ends At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.endTime)}</div>
                                                    </div>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Results Publish At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.resultTime)}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}

                                {serverStatus === 'COMPLETED' && (
                                    <motion.div variants={itemVariants} className={styles.inactiveCard} style={{ maxWidth: '800px', margin: '0 auto' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
                                                <Lock size={40} />
                                            </div>
                                            
                                            <div style={{ width: '100%' }}>
                                                <h2 style={{ fontWeight: 800, fontSize: '2.25rem', textAlign: 'center', marginBottom: '0.5rem', color: '#ef4444' }}>Voting Closed</h2>
                                                <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '2rem', fontSize: '1.1rem', fontWeight: 500 }}>
                                                    The voting phase has ended. Thank you for participating.
                                                </p>

                                                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2.5rem' }}>
                                                    {election.resultTime && (
                                                        <CountdownTimer
                                                            targetDate={election.resultTime}
                                                            phase="during"
                                                            label="Results Published In"
                                                            onComplete={fetchElectionStatus}
                                                        />
                                                    )}
                                                </div>

                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', padding: '1.5rem', border: '1px solid var(--border)' }}>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Started At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.startTime)}</div>
                                                    </div>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ended At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.endTime)}</div>
                                                    </div>
                                                    <div style={{ textAlign: 'center' }}>
                                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Results Release At (IST)</div>
                                                        <div style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>{formatISTDateTime(election.resultTime)}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}

                                {serverStatus === 'RESULT_PUBLISHED' && (
                                    <motion.div variants={itemVariants} className={styles.inactiveCard} style={{ maxWidth: '800px', margin: '0 auto' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(34,197,94,0.1)', color: '#22c55e' }}>
                                                <BarChart2 size={40} />
                                            </div>
                                            
                                            <div style={{ width: '100%', textAlign: 'center' }}>
                                                <h2 style={{ fontWeight: 800, fontSize: '2.25rem', marginBottom: '0.5rem', color: '#22c55e' }}>Results Published!</h2>
                                                <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '1.1rem', fontWeight: 500 }}>
                                                    The final results have been calculated and verified.
                                                </p>

                                                <button
                                                    className="btn btn-primary btn-large"
                                                    onClick={handleViewResults}
                                                    style={{ padding: '12px 32px', fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                                >
                                                    <BarChart2 size={20} /> View Results Details
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </>
                        )}
                    </>
                )}
            </motion.div>
        </div>
    );
};

export default VoterDashboard;
