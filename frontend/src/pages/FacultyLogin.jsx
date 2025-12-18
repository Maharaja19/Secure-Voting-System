import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import { School, ArrowRight, Mail, Lock, Chrome } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Auth.module.css';

const FacultyLogin = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const { loginFaculty } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        const queryParams = new URLSearchParams(location.search);
        const token = queryParams.get('token');
        const userData = queryParams.get('user');

        if (token && userData) {
            try {
                const user = JSON.parse(decodeURIComponent(userData));
                localStorage.setItem('token', token);
                localStorage.setItem('role', 'faculty');
                localStorage.setItem('user', JSON.stringify(user));
                window.location.href = '/dashboard/faculty';
            } catch (error) {
                console.error('Error parsing user data:', error);
            }
        }
    }, [location]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const result = await loginFaculty(email, password);
        if (result.success) {
            toast.success('Welcome back, Admin!');
            navigate('/dashboard/faculty');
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
                        <School size={32} />
                    </div>
                    <h1>Faculty Portal</h1>
                    <p className={styles.subtitle}>Administrative control center</p>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <Mail size={16} /> Academic Email
                        </label>
                        <input
                            type="email"
                            className={styles.input}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="admin@college.edu"
                            disabled={isLoading}
                        />
                    </div>

                    <div className={styles.inputGroup}>
                        <label className={styles.label}>
                            <Lock size={16} /> Confidential Password
                        </label>
                        <div className={styles.passwordWrapper}>
                            <input
                                type={showPassword ? "text" : "password"}
                                className={styles.input}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                placeholder="••••••••"
                                disabled={isLoading}
                            />
                            <button
                                type="button"
                                className={styles.passwordToggle}
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? 'Hide' : 'Show'}
                            </button>
                        </div>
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
                                Authorize Access <ArrowRight size={18} />
                            </span>
                        )}
                    </button>
                </form>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '2rem 0', color: 'var(--text-muted)' }}>
                    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                    <span style={{ fontSize: '0.8rem', fontWeight: '700' }}>OR CONTINUE WITH</span>
                    <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                </div>

                <button
                    className="btn btn-outline btn-large"
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                    onClick={() => {
                        window.location.href = 'http://localhost:5000/api/auth/google';
                    }}
                >
                    <Chrome size={20} /> Google Workspace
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

export default FacultyLogin;
