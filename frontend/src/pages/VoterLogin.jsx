import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { GraduationCap, ArrowRight, Mail, Key, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const VoterLogin = () => {
    const [email, setEmail] = useState('');
    const [referralCode, setReferralCode] = useState('');
    // OTP-first: step 2 state (challenge from /voter/login, code from e-mail)
    const [challengeId, setChallengeId] = useState(null);
    const [otp, setOtp] = useState('');
    const { loginVoter, verifyVoterOtp } = useAuth();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);

    // Step 1: request a code. The response is generic by design.
    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const result = await loginVoter(email, referralCode);
        if (result.success) {
            setChallengeId(result.challengeId);
            setOtp('');
            toast.info(result.message);
        } else {
            toast.error(result.message);
        }
        setIsLoading(false);
    };

    // Step 2: verify the code; only now is a session created.
    const handleVerify = async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(otp)) {
            toast.warning('Please enter the 6-digit code from your email');
            return;
        }
        setIsLoading(true);
        const result = await verifyVoterOtp(challengeId, otp);
        setIsLoading(false);
        if (!result.success) {
            toast.error(result.message);
            return;
        }
        if (result.user && result.user.allowViewOnly) {
            toast.info(result.user.alreadyVoted
                ? 'View-only access enabled. You have already voted in this election.'
                : 'View-only access: voting is not open right now.');
            navigate(`/election/${result.user.electionId}`);
        } else {
            toast.success('Login Successful!');
            navigate('/dashboard/voter');
        }
    };

    return (
        <div className={styles.page}>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className={styles.container}
            >
                <div className={styles.header}>
                    <div className={styles.logoCircle} style={{ background: 'transparent', boxShadow: 'none' }}>
                        <img src="/securevote.png" alt="SecureVote Logo" style={{ height: '64px', width: 'auto', objectFit: 'contain' }} />
                    </div>
                    <h1>Voter Login</h1>
                    <p className={styles.subtitle}>Secure access to your voting portal</p>
                <div className={styles.infoBox} style={{ background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '0.9rem' }}>
                    <p style={{ margin: '0 0 8px 0' }}><strong>Already voted?</strong> Log in with your credentials to view election details and results.</p>
                    <p style={{ margin: '0' }}>A one-time verification code is emailed for every login.</p>
                </div>
                </div>

                {challengeId ? (
                <form onSubmit={handleVerify} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <ShieldCheck size={16} /> Verification Code
                        </label>
                        <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            className={styles.input}
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                            required
                            placeholder="6-digit code"
                            disabled={isLoading}
                        />
                    </div>
                    <button
                        type="submit"
                        className="btn btn-primary btn-large"
                        disabled={isLoading}
                        style={{ width: '100%', marginTop: 'var(--spacing-md)' }}
                    >
                        {isLoading ? <span className="spinner"></span> : 'Verify & Continue'}
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={isLoading}
                        onClick={() => { setChallengeId(null); setOtp(''); }}
                        style={{ width: '100%', marginTop: 'var(--spacing-sm)' }}
                    >
                        Use a different email / request a new code
                    </button>
                </form>
                ) : (
                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <Mail size={16} /> Registered Email
                        </label>
                        <input
                            type="email"
                            className={styles.input}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="voter@college.edu"
                            disabled={isLoading}
                        />
                    </div>

                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <Key size={16} /> Election Referral Code
                        </label>
                        <input
                            type="text"
                            className={styles.input}
                            value={referralCode}
                            onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                            required
                            placeholder="ELEC-2024"
                            style={{ textTransform: 'uppercase' }}
                            disabled={isLoading}
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary btn-large"
                        disabled={isLoading}
                        style={{ width: '100%', marginTop: 'var(--spacing-md)' }}
                    >
                        {isLoading ? (
                            <span className="spinner"></span>
                        ) : (
                            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                Authenticate & Enter <ArrowRight size={18} />
                            </span>
                        )}
                    </button>
                </form>
                )}

                <div className={styles.footer}>
                    <Link to="/" className={styles.backLink}>
                        Back to Home
                    </Link>
                </div>
            </motion.div>
        </div>
    );
};

export default VoterLogin;
