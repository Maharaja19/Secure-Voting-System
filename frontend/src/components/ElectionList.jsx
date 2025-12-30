import { useEffect, useState, useRef } from 'react';
import PropTypes from 'prop-types';
import api from '../services/api';
import { CheckCircle, Clock, Calendar, Globe, Hash, ArrowRight, Activity, Layers, Edit3, Users } from 'lucide-react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, animate } from 'framer-motion';
import styles from '../styles/Election.module.css';
import EditElectionForm from './EditElectionForm';

const CountUp = ({ to }) => {
    const nodeRef = useRef();

    useEffect(() => {
        const node = nodeRef.current;
        const controls = animate(0, to, {
            duration: 1.5,
            ease: "circOut",
            onUpdate: (value) => {
                if (node) node.textContent = Math.round(value);
            }
        });
        return () => controls.stop();
    }, [to]);

    return <span ref={nodeRef} />;
};

CountUp.propTypes = { to: PropTypes.number.isRequired };

const StatsCard = ({ title, value, icon, color }) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={styles.statsCard}
        style={{
            background: 'var(--card-bg)',
            padding: '1.5rem',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: 'var(--shadow-sm)'
        }}
    >
        <div style={{
            background: `${color}20`,
            padding: '12px',
            borderRadius: '12px',
            color: color
        }}>
            {icon}
        </div>
        <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{title}</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1 }}>
                <CountUp to={value} />
            </div>
        </div>
    </motion.div>
);

StatsCard.propTypes = {
    title: PropTypes.string.isRequired,
    value: PropTypes.number.isRequired,
    icon: PropTypes.node.isRequired,
    color: PropTypes.string.isRequired
};

const ElectionList = () => {
    const [editingElection, setEditingElection] = useState(null);
    const [elections, setElections] = useState([]);
    const [electionStats, setElectionStats] = useState({});
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchAllData = async () => {
            try {
                const { data } = await api.get('/election/votes');
                setElections(data);
                
                // Fetch live stats for each election
                const statsPromises = data.map(async (election) => {
                    try {
                        const statsResponse = await api.get(`/election/${election._id}/live-stats`);
                        return { [election._id]: statsResponse.data };
                    } catch (error) {
                        console.error(`Failed to fetch live stats for election ${election._id}:`, error);
                        return { [election._id]: null };
                    }
                });
                
                const statsResults = await Promise.all(statsPromises);
                const allStats = {};
                statsResults.forEach(stat => Object.assign(allStats, stat));
                setElectionStats(allStats);
                
                setLoading(false);
            } catch (error) {
                console.error('Failed to fetch elections:', error);
                console.error('Error details:', {
                    message: error.message,
                    response: error.response?.data,
                    status: error.response?.status
                });
                toast.error(error.response?.data?.message || "Failed to load elections");
                setLoading(false);
            }
        };
        
        fetchAllData();
        const interval = setInterval(fetchAllData, 10000);
        return () => clearInterval(interval);
    }, []);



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

    const canEditElection = (election) => {
        const now = new Date();
        const start = new Date(election.startTime);
        return now < start;
    };

    const handleEditElection = (election) => {
        setEditingElection(election);
    };

    const handleCloseEdit = () => {
        setEditingElection(null);
    };

    const handleSaveElection = (updatedElection) => {
        setElections(prevElections => 
            prevElections.map(election => 
                election._id === updatedElection._id ? updatedElection : election
            )
        );
        setEditingElection(null);
    };

    const formatDate = (dateString) => new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

    // Calculate Stats
    const totalElections = elections.length;
    const activeElections = elections.filter(e => {
        const now = new Date();
        const start = new Date(e.startTime);
        const end = new Date(e.endTime);
        return now >= start && now <= end;
    }).length;
    const completedElections = elections.filter(e => new Date() > new Date(e.endTime)).length;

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
        <div>
            {editingElection && (
                <EditElectionForm
                    electionId={editingElection._id}
                    initialData={editingElection}
                    onClose={handleCloseEdit}
                    onSave={handleSaveElection}
                />
            )}
            <div className={styles.sectionHeader}>
                <div style={{ marginBottom: '2.5rem' }}>
                    <h2 className={styles.sectionTitle}>Election Library</h2>
                    <p className={styles.sectionSubtitle}>Monitor live performance and manage active ballots.</p>
                </div>
            </div>

            {/* Stats Overview */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '1.5rem',
                marginBottom: '3rem'
            }}>
                <StatsCard
                    title="Total Elections"
                    value={totalElections}
                    icon={<Layers size={24} />}
                    color="#6366f1"
                />
                <StatsCard
                    title="Live Now"
                    value={activeElections}
                    icon={<Activity size={24} />}
                    color="#ec4899"
                />
                <StatsCard
                    title="Completed"
                    value={completedElections}
                    icon={<CheckCircle size={24} />}
                    color="#22c55e"
                />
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
                                    {/* Live Stats */}
                                    {electionStats[election._id] && (
                                        <div className={styles.detailItem} style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-light)' }}>
                                            <Users size={14} color="var(--success)" />
                                            <span className={styles.detailLabel}>VOTING STATS</span>
                                            <span className={styles.detailValue} style={{ color: 'var(--success)', fontWeight: '600' }}>
                                                {electionStats[election._id].votesCast}/{electionStats[election._id].totalVoters} ({electionStats[election._id].turnoutPercentage}%)
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className={styles.actions}>
                                    {canEditElection(election) && (
                                        <button
                                            className="btn btn-secondary"
                                            onClick={() => handleEditElection(election)}
                                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 700, marginRight: '0.5rem' }}
                                        >
                                            <Edit3 size={16} />
                                            Edit
                                        </button>
                                    )}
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
