import { Link } from 'react-router-dom';
import { 
    GraduationCap, 
    Building2, 
    HeartHandshake, 
    Landmark, 
    Network, 
    Trophy, 
    Home, 
    Shield, 
    Zap, 
    Users, 
    ArrowRight,
    ShieldCheck
} from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/LandingPage.module.css';

const supportedOrganizations = [
    {
        icon: <GraduationCap size={28} />,
        title: 'Universities & Colleges',
        description: 'Student councils, senate elections, faculty boards, and departmental votes.',
        color: '#2563eb'
    },
    {
        icon: <Building2 size={28} />,
        title: 'Companies & Enterprises',
        description: 'Board of directors elections, employee union voting, and shareholder resolutions.',
        color: '#0d9488'
    },
    {
        icon: <HeartHandshake size={28} />,
        title: 'NGOs & Non-Profits',
        description: 'Trustee elections, executive board polls, and charter amendment voting.',
        color: '#d97706'
    },
    {
        icon: <Landmark size={28} />,
        title: 'Government & Public Bodies',
        description: 'Civic committee polls, local council decisions, and public consultations.',
        color: '#7c3aed'
    },
    {
        icon: <Network size={28} />,
        title: 'Professional Associations',
        description: 'Bar association elections, medical council voting, and industry guild polls.',
        color: '#0284c7'
    },
    {
        icon: <Trophy size={28} />,
        title: 'Clubs & Societies',
        description: 'Sports club leadership, alumni associations, and community club elections.',
        color: '#e11d48'
    },
    {
        icon: <Home size={28} />,
        title: 'Residential Communities',
        description: 'HOA board elections, tenant association polls, and community budget approvals.',
        color: '#059669'
    }
];

const LandingPage = () => {
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.15
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };

    return (
        <div className={styles.landingPage}>
            {/* Top Navigation */}
            <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)', position: 'sticky', top: 0, zIndex: 100, padding: '1rem 0' }}>
                <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <img 
                            src="/securevote.png" 
                            alt="SecureVote Logo" 
                            style={{ height: '40px', width: 'auto', borderRadius: '6px', display: 'block' }} 
                        />
                        <div>
                            <span style={{ fontWeight: 800, fontSize: '1.25rem', color: 'var(--text-main)', display: 'block' }}>
                                Secure Voting Platform
                            </span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, display: 'block' }}>
                                Open Secure Election Technology
                            </span>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem' }}>
                        <Link to="/login/voter" className="btn btn-outline btn-small">Voter Login</Link>
                        <Link to="/login/commissioner" className="btn btn-primary btn-small">Commissioner Portal</Link>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <div className={styles.heroSection}>
                <div className={styles.container}>
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={containerVariants}
                        className={styles.heroContent}
                    >
                        <motion.div variants={itemVariants} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb', padding: '6px 16px', borderRadius: '100px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '1.5rem' }}>
                            <ShieldCheck size={16} /> Government-Grade Cryptographic Voting System
                        </motion.div>
                        <motion.h1 variants={itemVariants} className={styles.heroTitle}>
                            Secure Voting Platform for <span className={styles.highlight}>Any Organization</span>
                        </motion.h1>
                        <motion.p variants={itemVariants} className={styles.heroSubtitle}>
                            Empower your institution with tamper-proof elections, multi-factor OTP & facial verification, instant cryptographic audit reports, and multi-organization adaptability.
                        </motion.p>
                        <motion.div variants={itemVariants} className={styles.heroButtons}>
                            <Link to="/login/voter" className="btn btn-primary btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                Cast Your Vote <ArrowRight size={18} />
                            </Link>
                            <Link to="/login/commissioner" className="btn btn-outline btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <Shield size={18} /> Election Commissioner Portal
                            </Link>
                        </motion.div>
                    </motion.div>
                </div>
            </div>

            {/* Supported Organizations Section */}
            <div style={{ padding: '5rem 0', background: 'var(--surface)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                <div className={styles.container}>
                    <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                            ORGANIZATION-INDEPENDENT DEMOCRACY
                        </span>
                        <h2 style={{ fontSize: '2.5rem', fontWeight: 900, marginTop: '0.5rem', color: 'var(--text-main)' }}>
                            Built for Institutions of Every Scale
                        </h2>
                        <p style={{ color: 'var(--text-secondary)', maxWidth: '650px', margin: '0.75rem auto 0 auto', fontSize: '1.1rem' }}>
                            Configurable domain boundaries, custom organization branding, and universal integrity controls tailored to your governing requirements.
                        </p>
                    </div>

                    <motion.div 
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={containerVariants}
                        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}
                    >
                        {supportedOrganizations.map((org, index) => (
                            <motion.div 
                                key={index} 
                                variants={itemVariants}
                                whileHover={{ y: -5 }}
                                style={{
                                    background: 'var(--card-bg)',
                                    padding: '2rem',
                                    borderRadius: '16px',
                                    border: '1px solid var(--border)',
                                    boxShadow: 'var(--shadow-sm)',
                                    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
                                }}
                            >
                                <div style={{
                                    width: '54px',
                                    height: '54px',
                                    borderRadius: '14px',
                                    background: `${org.color}15`,
                                    color: org.color,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginBottom: '1.25rem'
                                }}>
                                    {org.icon}
                                </div>
                                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
                                    {org.title}
                                </h3>
                                <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: '1.5', margin: 0 }}>
                                    {org.description}
                                </p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </div>

            {/* Core Pillars Section */}
            <div className={styles.featuresSection}>
                <div className={styles.container}>
                    <motion.h2
                        initial={{ opacity: 0 }}
                        whileInView={{ opacity: 1 }}
                        viewport={{ once: true }}
                        className={styles.sectionTitle}
                    >
                        Engineered for High-Trust Integrity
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
                            <h3>Biometric & OTP Verification</h3>
                            <p>Dual-factor identity verification combining 6-digit email OTPs with AI face recognition prevents impersonation.</p>
                        </motion.div>
                        <motion.div variants={itemVariants} className={styles.featureCard}>
                            <div className={styles.featureIcon}>
                                <Zap size={32} />
                            </div>
                            <h3>Cryptographic Audit Trail</h3>
                            <p>Every vote creates an immutable audit record with SHA-256 report verification for absolute transparency.</p>
                        </motion.div>
                        <motion.div variants={itemVariants} className={styles.featureCard}>
                            <div className={styles.featureIcon}>
                                <Users size={32} />
                            </div>
                            <h3>Institutional Branding</h3>
                            <p>Customize election reports, emails, and voter portals with official organization titles and logos.</p>
                        </motion.div>
                    </motion.div>
                </div>
            </div>

            {/* Footer */}
            <footer className={styles.landingFooter}>
                <div className={styles.container} style={{ textAlign: 'center' }}>
                    <p>© 2026 Secure Voting Platform — Powered by Open Secure Election Technology.</p>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
