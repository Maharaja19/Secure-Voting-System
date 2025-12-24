import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { School, Chrome } from 'lucide-react';
import styles from '../styles/Auth.module.css';

const FacultyRegister = () => {
    const navigate = useNavigate();

    useEffect(() => {
        // Show info message
        toast.info('Faculty accounts are created automatically on first Google sign-in.');
    }, []);

    const handleGoogleLogin = async () => {
        try {
            // Try to initiate Google OAuth
            window.location.href = `${import.meta.env.VITE_API_URL}/api/auth/google`;
        } catch (error) {
            console.error('Google OAuth error:', error);
            toast.error('Google OAuth is not configured. Please contact the administrator.');
        }
    };

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                <div className={styles.header}>
                    <div className={styles.logo}>
                        <div className={styles.logoCircle}>
                            <School size={32} />
                        </div>
                    </div>
                    <h1>Faculty Registration</h1>
                    <p className={styles.subtitle}>Secure Google OAuth Registration</p>
                </div>

                <div className={styles.form}>
                    <div className={styles.infoBox}>
                        <p>Faculty accounts are created automatically on first Google sign-in.</p>
                        <p>This ensures only verified institutional accounts can access the admin panel.</p>
                    </div>

                    <button
                        className="btn btn-primary btn-large"
                        style={{ width: '100%', marginBottom: '1rem' }}
                        onClick={handleGoogleLogin}
                    >
                        <Chrome size={20} style={{ marginRight: '8px' }} />
                        Register with Google
                    </button>

                    <div className={styles.footer}>
                        <p>Already have an account? <Link to="/login/faculty">Sign In</Link></p>
                        <Link to="/" className={styles.backLink}>
                            ← Back to Home
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FacultyRegister;