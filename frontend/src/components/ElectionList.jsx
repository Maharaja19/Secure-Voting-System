import { useEffect, useState, useRef } from 'react';
import PropTypes from 'prop-types';
import api from '../services/api';
import { CheckCircle, Clock, Calendar, Globe, Hash, ArrowRight, Activity, Layers, Edit3, Users } from 'lucide-react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, animate } from 'framer-motion';
import styles from '../styles/Election.module.css';
import EditElectionForm from './EditElectionForm';
import { formatISTDateTime, getElectionStatusFromDates } from '../utils/timeUtilsFrontend';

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
            color: color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
        }}>
            {icon}
        </div>
        <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{title}</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, lineHeight: 1, color: 'var(--text-main)' }}>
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

const CountdownTimer = ({ election }) => {
    const [timeLeft, setTimeLeft] = useState('');
    const [label, setLabel] = useState('');

    useEffect(() => {
        const calculateTime = () => {
            const now = new Date();
            const start = new Date(election.startTime);
            const end = new Date(election.endTime);
            const result = new Date(election.resultTime);
            
            let diff = 0;
            if (now < start) {
                setLabel('Starts In');
                diff = start - now;
            } else if (now < end) {
                setLabel('Ends In');
                diff = end - now;
            } else if (now < result) {
                setLabel('Results In');
                diff = result - now;
            } else {
                setLabel('Closed');
                setTimeLeft('Results Published');
                return;
            }

            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);

            setTimeLeft(`${days}d ${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`);
        };

        calculateTime();
        const timer = setInterval(calculateTime, 1000);
        return () => clearInterval(timer);
    }, [election]);

    return (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', backgroundColor: 'var(--surface)', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{label}:</span>
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'monospace' }}>{timeLeft}</span>
        </div>
    );
};

CountdownTimer.propTypes = {
    election: PropTypes.object.isRequired
};

const TimelineStep = ({ label, active, completed }) => {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, position: 'relative' }}>
            <div style={{
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                backgroundColor: active ? 'var(--primary)' : completed ? '#10b981' : 'var(--border)',
                border: active ? '3px solid rgba(37, 99, 235, 0.35)' : 'none',
                zIndex: 2,
                transition: 'all 0.3s'
            }} />
            <span style={{
                fontSize: '0.65rem',
                fontWeight: active ? 800 : 600,
                color: active ? 'var(--text-main)' : 'var(--text-muted)',
                marginTop: '4px',
                textAlign: 'center',
                whiteSpace: 'nowrap'
            }}>
                {label}
            </span>
        </div>
    );
};

TimelineStep.propTypes = {
    label: PropTypes.string.isRequired,
    active: PropTypes.bool.isRequired,
    completed: PropTypes.bool.isRequired
};

const CardTimeline = ({ election }) => {
    const status = getElectionStatusFromDates(election.startTime, election.endTime, election.resultTime);
    
    const steps = ['UPCOMING', 'ACTIVE', 'COMPLETED', 'RESULT_PUBLISHED'];
    const currentIdx = steps.indexOf(status);

    return (
        <div style={{ margin: '1.25rem 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', position: 'relative', padding: '0 10px' }}>
            {/* Background connection line */}
            <div style={{
                position: 'absolute',
                top: '5px',
                left: '25px',
                right: '25px',
                height: '2px',
                backgroundColor: 'var(--border)',
                zIndex: 1
            }} />
            {/* Active connection line */}
            <div style={{
                position: 'absolute',
                top: '5px',
                left: '25px',
                width: `${currentIdx > 0 ? (currentIdx / (steps.length - 1)) * 100 : 0}%`,
                maxWidth: 'calc(100% - 50px)',
                height: '2px',
                backgroundColor: '#10b981',
                zIndex: 1,
                transition: 'width 0.3s'
            }} />
            
            <TimelineStep label="Upcoming" active={status === 'UPCOMING'} completed={currentIdx > 0} />
            <TimelineStep label="Active" active={status === 'ACTIVE'} completed={currentIdx > 1} />
            <TimelineStep label="Completed" active={status === 'COMPLETED'} completed={currentIdx > 2} />
            <TimelineStep label="Published" active={status === 'RESULT_PUBLISHED'} completed={currentIdx > 3} />
        </div>
    );
};

CardTimeline.propTypes = {
    election: PropTypes.object.isRequired
};

const ElectionList = () => {
    const [editingElection, setEditingElection] = useState(null);
    const [elections, setElections] = useState([]);
    const [electionStats, setElectionStats] = useState({});
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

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
        } catch (error) {
            console.error('Failed to fetch elections:', error);
            toast.error(error.response?.data?.message || "Failed to load elections");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAllData();
        const interval = setInterval(fetchAllData, 10000);
        return () => clearInterval(interval);
    }, []);

    const getStatusBadge = (election) => {
        const status = getElectionStatusFromDates(election.startTime, election.endTime, election.resultTime);

        if (status === 'UPCOMING') return <span style={{ background: 'var(--background)', color: 'var(--text-muted)', border: '1px solid var(--border)', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>UPCOMING</span>;
        if (status === 'ACTIVE') return <span style={{ background: 'rgba(37, 99, 235, 0.1)', color: 'var(--primary)', border: '1px solid var(--primary)', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>ACTIVE</span>;
        if (status === 'COMPLETED') return <span style={{ background: 'rgba(217, 119, 6, 0.1)', color: '#d97706', border: '1px solid #d97706', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>COMPLETED</span>;
        return <span style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', border: '1px solid #10b981', padding: '4px 12px', borderRadius: '100px', fontSize: '0.7rem', fontWeight: 800 }}>RESULTS PUBLISHED</span>;
    };

    const canEditElection = (election) => {
        return getElectionStatusFromDates(election.startTime, election.endTime, election.resultTime) === 'UPCOMING';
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

    const formatDate = (dateString) => formatISTDateTime(dateString, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });

    // Calculate Stats
    const totalElectionsCount = elections.length;
    const activeElectionsCount = elections.filter(e => {
        return getElectionStatusFromDates(e.startTime, e.endTime, e.resultTime) === 'ACTIVE';
    }).length;

    let totalVotersSum = 0;
    let votesCastSum = 0;
    Object.values(electionStats).forEach(stat => {
        if (stat) {
            totalVotersSum += (stat.totalVoters || 0);
            votesCastSum += (stat.votesCast || 0);
        }
    });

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

            {/* Stats Overview - 4 Cards */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '1.5rem',
                marginBottom: '3rem'
            }}>
                <StatsCard
                    title="Total Elections"
                    value={totalElectionsCount}
                    icon={<Layers size={22} />}
                    color="#6366f1"
                />
                <StatsCard
                    title="Active Elections"
                    value={activeElectionsCount}
                    icon={<Activity size={22} />}
                    color="#ec4899"
                />
                <StatsCard
                    title="Total Voters"
                    value={totalVotersSum}
                    icon={<Users size={22} />}
                    color="#06b6d4"
                />
                <StatsCard
                    title="Votes Cast"
                    value={votesCastSum}
                    icon={<CheckCircle size={22} />}
                    color="#10b981"
                />
            </div>

            {elections.length === 0 ? (
                <div className="empty-state" style={{ padding: '6rem 2rem', textAlign: 'center' }}>
                    <Calendar size={48} style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }} />
                    <h3 style={{ fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>No Elections Available</h3>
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
                                <div className={styles.header} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                                    <div>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <span>🏢</span> {typeof election.organization === 'string' ? election.organization : (election.organization?.name || election.organizationName || 'Secure Voting Platform')}
                                        </div>
                                        <h3 className={styles.name} style={{ margin: '0 0 0.5rem 0' }}>{election.name}</h3>
                                        <CountdownTimer election={election} />
                                    </div>
                                    {getStatusBadge(election)}
                                </div>

                                <CardTimeline election={election} />

                                <div className={styles.details} style={{ marginBottom: '1.5rem' }}>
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
                                    
                                    {/* Turnout Stats Compact Grid */}
                                    {electionStats[election._id] && (
                                        <div style={{ 
                                            display: 'grid', 
                                            gridTemplateColumns: 'repeat(3, 1fr)', 
                                            gap: '0.5rem', 
                                            marginTop: '1rem', 
                                            padding: '0.75rem', 
                                            background: 'var(--surface)', 
                                            borderRadius: '8px', 
                                            border: '1px solid var(--border)' 
                                        }}>
                                            <div style={{ textAlign: 'center' }}>
                                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700 }}>ELIGIBLE</div>
                                                <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 800 }}>{electionStats[election._id].totalVoters}</div>
                                            </div>
                                            <div style={{ textAlign: 'center', borderLeft: '1px solid var(--border)', borderRight: '1px solid var(--border)' }}>
                                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700 }}>VOTES CAST</div>
                                                <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 800 }}>{electionStats[election._id].votesCast}</div>
                                            </div>
                                            <div style={{ textAlign: 'center' }}>
                                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700 }}>TURNOUT</div>
                                                <div style={{ fontSize: '0.9rem', color: '#10b981', fontWeight: 800 }}>{electionStats[election._id].turnoutPercentage}%</div>
                                            </div>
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
