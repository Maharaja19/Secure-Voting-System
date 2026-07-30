import { useAuth } from '../context/AuthContext';
import { LogOut, User, Moon, Sun, ShieldCheck } from 'lucide-react';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import PropTypes from 'prop-types';
import styles from '../styles/Dashboard.module.css';

const Navbar = ({ role }) => {
    const { user, logout } = useAuth();
    const [theme, setTheme] = useState('light');

    useEffect(() => {
        const savedTheme = localStorage.getItem('theme');
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const initialTheme = savedTheme || (systemPrefersDark ? 'dark' : 'light');
        setTheme(initialTheme);
        document.documentElement.setAttribute('data-theme', initialTheme);
    }, []);

    const toggleTheme = () => {
        const newTheme = theme === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    };

    return (
        <nav className={styles.navbar} style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)', position: 'sticky', top: 0, zIndex: 100, padding: '0.75rem 0' }}>
            <div className={styles.container} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <img 
                        src="/securevote.png" 
                        alt="SecureVote Logo" 
                        style={{ height: '36px', width: 'auto', borderRadius: '6px', display: 'block' }} 
                    />
                    <div>
                        <span style={{ fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.02em', color: 'var(--text-main)', display: 'block' }}>
                            Secure Voting Platform
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, display: 'block' }}>
                            {role === 'commissioner' ? 'Election Commissioner Portal' : 'Voter Portal'}
                        </span>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 16px', background: 'var(--background)', borderRadius: '100px', border: '1px solid var(--border)' }}>
                        <User size={16} color="var(--primary)" />
                        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-main)' }}>{user?.name || user?.email}</span>
                    </div>

                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className={styles.themeToggle}
                        onClick={toggleTheme}
                        style={{ width: '36px', height: '36px', padding: 0 }}
                    >
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={theme}
                                initial={{ y: 10, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                exit={{ y: -10, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                            >
                                {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                            </motion.div>
                        </AnimatePresence>
                    </motion.button>

                    <button
                        onClick={logout}
                        className="btn btn-outline btn-small"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                    >
                        <LogOut size={16} /> Logout
                    </button>
                </div>
            </div>
        </nav>
    );
};

Navbar.propTypes = {
    role: PropTypes.oneOf(['commissioner', 'voter']).isRequired
};

export default Navbar;
