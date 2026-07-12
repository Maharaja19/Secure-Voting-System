import { Link } from 'react-router-dom';
import { GraduationCap, School, Shield, Zap, Users, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/LandingPage.module.css';

const LandingPage = () => {
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.2
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };

    return (
        <div className={styles.landingPage}>
            {/* Hero Section */}
            <div className={styles.heroSection}>
                <div className={styles.container}>
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={containerVariants}
                        className={styles.heroContent}
                    >
                        <motion.h1 variants={itemVariants} className={styles.heroTitle}>
                            Elevate Campus <span className={styles.highlight}>Democracy</span>
                        </motion.h1>
                        <motion.p variants={itemVariants} className={styles.heroSubtitle}>
                            A premium, secure, and transparent voting experience designed for the next generation of academic leaders.
                        </motion.p>
                        <motion.div variants={itemVariants} className={styles.heroButtons}>
                            <Link to="/login/voter" className="btn btn-primary btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <GraduationCap size={20} /> Voter Portal <ArrowRight size={16} />
                            </Link>
                            <Link to="/login/commissioner" className="btn btn-outline btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <School size={20} /> Election Commissioner Administration
                            </Link>
                        </motion.div>
                    </motion.div>
                </div>
            </div>

            {/* Features Section */}
            <div className={styles.featuresSection}>
                <div className={styles.container}>
                    <motion.h2
                        initial={{ opacity: 0 }}
                        whileInView={{ opacity: 1 }}
                        viewport={{ once: true }}
                        className={styles.sectionTitle}
                    >
                        Engineered for Excellence
                    </motion.h2>
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={containerVariants}
                        className={styles.featuresGrid}
                    >
                        <motion.div variants={itemVariants} className={styles.featureCard}>
                            <div className={styles.featureIcon}>
                                <Shield size={32} />
                            </div>
                            <h3>Unrivaled Security</h3>
                            <p>Multi-layer encryption and voter domain verification ensure every vote is authentic and immutable.</p>
                        </motion.div>
                        <motion.div variants={itemVariants} className={styles.featureCard}>
                            <div className={styles.featureIcon}>
                                <Zap size={32} />
                            </div>
                            <h3>Instant Insights</h3>
                            <p>Real-time analytics and beautiful visualization of election data as the votes come in.</p>
                        </motion.div>
                        <motion.div variants={itemVariants} className={styles.featureCard}>
                            <div className={styles.featureIcon}>
                                <Users size={32} />
                            </div>
                            <h3>Intuitive Design</h3>
                            <p>A seamless, accessible interface that makes participating in campus elections a pleasure.</p>
                        </motion.div>
                    </motion.div>
                </div>
            </div>

            {/* Footer */}
            <footer className={styles.landingFooter}>
                <div className={styles.container}>
                    <p>© 2026 AI - Powered Secure Voting System. Built with precision for academic integrity.</p>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
