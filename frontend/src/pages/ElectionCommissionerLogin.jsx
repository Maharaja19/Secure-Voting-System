import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { School, Chrome } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const ElectionCommissionerLogin = () => {
    const location = useLocation();

    useEffect(() => {
        const queryParams = new URLSearchParams(location.search);
        const token = queryParams.get('token');
        const userData = queryParams.get('user');

        if (token && userData) {
            try {
                const user = JSON.parse(decodeURIComponent(userData));
                localStorage.setItem('token', token);
                localStorage.setItem('role', 'commissioner');
                localStorage.setItem('user', JSON.stringify(user));
                window.location.href = '/dashboard/commissioner';
            } catch (error) {
                console.error('Error parsing user data:', error);
            }
        }
    }, [location]);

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
                    <h1>Election Commissioner Portal</h1>
                    <p className={styles.subtitle}>Administrative control center</p>
                </div>

                <button
                    className="btn btn-primary btn-large"
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                    onClick={() => {
                        const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                        const googleAuthUrl = isLocalhost ? 'http://localhost:5000/api/auth/google' : '/api/auth/google';
                        window.location.href = googleAuthUrl;
                    }}
                >
                    <Chrome size={20} /> Continue with Google
                </button>

                <div className={styles.footer}>
                    <Link to="/" className={styles.backLink}>
                        Back to Home
                    </Link>
                </div>
            </motion.div>
        </div>
    );
};

export default ElectionCommissionerLogin;
