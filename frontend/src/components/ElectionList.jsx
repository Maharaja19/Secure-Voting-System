import { useEffect, useState } from 'react';
import api from '../services/api';
import { Play, CheckCircle, Clock, Calendar, Globe, Hash, ArrowRight, ShieldCheck } from 'lucide-react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/Election.module.css';

const ElectionList = () => {
    const [elections, setElections] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        fetchElections();
        const interval = setInterval(fetchElections, 10000);
        return () => clearInterval(interval);
    }, []);

    const fetchElections = async () => {
        try {
            const { data } = await api.get('/election/votes');
            setElections(data);
            setLoading(false);
        } catch (error) {
            toast.error("Failed to load elections");
            setLoading(false);
        }
    };

    const getStatusBadge = (election) => {
        const now = new Date();
        const start = new Date(election.startTime);
        const end = new Date(election.endTime);
        const result = new Date(election.resultTime);

        if (now < start) return <span style={{ background: 'var(--background)', color: 'var(--text-muted)', border: '1px solid var(--border)', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>UPCOMING</span>;
        if (now >= start && now <= end) return <span style={{ background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary)', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>ONGOING</span>;
        if (now > end && now < result) return <span style={{ background: 'var(--warning-light)', color: '#b45309', border: '1px solid #d97706', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>PROCESSING</span>;
        return <span style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#16a34a', border: '1px solid #16a34a', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>COMPLETED</span>;
    };

    const formatDate = (dateString) => new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

    if (loading) return <div className="loadingContainer"><div className="loader"></div></div>;

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };

    return (
        <div className={styles.sectionHeader}>
            <div style={{ marginBottom: '2.5rem' }}>
                <h2 className={styles.sectionTitle}>Election Library</h2>
                <p className={styles.sectionSubtitle}>Monitor live performance and manage active ballots.</p>
            </div>

            {elections.length === 0 ? (
                <div className="empty-state" style={{ padding: '6rem 2rem' }}>
                    <Calendar size={48} style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }} />
                    <h3 style={{ fontWeight: 800, color: 'var(--text-main)' }}>No Active Ballots</h3>
                    <p style={{ color: 'var(--text-secondary)' }}>Initiate your first election from the Sidebar to start collecting votes.</p>
                </div>
            ) : (
                <motion.div
                    initial="hidden"
                    animate="visible"
                    variants={containerVariants}
                    className={styles.listContainer}
                >
                    <AnimatePresence>
                        {elections.map((election) => (
                            <motion.div key={election._id} variants={itemVariants} className={styles.card}>
                                <div className={styles.header}>
                                    <h3 className={styles.name}>{election.name}</h3>
                                    {getStatusBadge(election)}
                                </div>

                                <div className={styles.details}>
                                    <div className={styles.detailItem}>
                                        <Hash size={14} color="var(--primary)" />
                                        <span className={styles.detailLabel}>CODE</span>
                                        <span className={styles.detailValue}>{election.referralCode}</span>
                                    </div>
                                    <div className={styles.detailItem}>
                                        <Globe size={14} color="var(--primary)" />
                                        <span className={styles.detailLabel}>DOMAIN</span>
                                        <span className={styles.detailValue}>{election.allowedDomain}</span>
                                    </div>
                                    <div className={styles.detailItem}>
                                        <Clock size={14} color="var(--primary)" />
                                        <span className={styles.detailLabel}>WINDOW</span>
                                        <span className={styles.detailValue}>{formatDate(election.startTime)} - {formatDate(election.endTime)}</span>
                                    </div>
                                </div>

                                <div className={styles.actions}>
                                    <button
                                        className="btn btn-primary"
                                        onClick={() => navigate(`/election/${election._id}`)}
                                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 700 }}
                                    >
                                        Control Center <ArrowRight size={16} />
                                    </button>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </motion.div>
            )}
        </div>
    );
};

export default ElectionList;
