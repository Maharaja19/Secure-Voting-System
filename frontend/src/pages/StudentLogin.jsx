import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { GraduationCap, ArrowRight, Mail, Key } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const StudentLogin = () => {
    const [email, setEmail] = useState('');
    const [referralCode, setReferralCode] = useState('');
    const { loginStudent } = useAuth();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const result = await loginStudent(email, referralCode);
        if (result.success) {
            toast.success('Login Successful!');
            navigate('/dashboard/student');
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
                    <div className={styles.logoCircle}>
                        <GraduationCap size={32} />
                    </div>
                    <h1>Student Login</h1>
                    <p className={styles.subtitle}>Secure access to your voting portal</p>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <Mail size={16} /> College Email
                        </label>
                        <input
                            type="email"
                            className={styles.input}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="student@college.edu"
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

export default StudentLogin;
