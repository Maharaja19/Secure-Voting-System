import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { GraduationCap, ArrowRight, Mail, Key } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const VoterLogin = () => {
    const [email, setEmail] = useState('');
    const [referralCode, setReferralCode] = useState('');
    const { loginVoter } = useAuth();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const result = await loginVoter(email, referralCode);
        if (result.success) {
            // Check if user has already voted (view-only mode)
            const userData = JSON.parse(localStorage.getItem('user'));
            if (userData && userData.allowViewOnly) {
                toast.info('View-only access enabled. You have already voted in this election.');
                // Navigate directly to election details page instead of dashboard
                navigate(`/election/${userData.electionId}`);
            } else {
                toast.success('Login Successful!');
                navigate('/dashboard/voter');
            }
        } else {
            toast.error(result.message);
        }
        setIsLoading(false);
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
                    <p style={{ margin: '0' }}>OTP is only required for first-time voting.</p>
                </div>
                </div>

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
