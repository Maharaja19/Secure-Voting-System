import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { Activity, Users, TrendingUp} from 'lucide-react';
import { motion } from 'framer-motion';
import styles from '../styles/Election.module.css';

const LiveElectionStats = () => {
    const [electionStats, setElectionStats] = useState([]);
    const [loading, setLoading] = useState(true);
    const intervalRef = useRef(null);
    
    useEffect(() => {
        const fetchAllLiveStats = async () => {
            try {
                setLoading(true);
                // First get all elections created by this faculty
                const electionsResponse = await api.get('/election/votes');
                const elections = electionsResponse.data;

                // Fetch live stats for each election
                const statsPromises = elections.map(async (election) => {
                    try {
                        const statsResponse = await api.get(`/election/${election._id}/live-stats`);
                        return {
                            ...election,
                            liveStats: statsResponse.data
                        };
                    } catch (error) {
                        console.error(`Failed to fetch live stats for election ${election._id}:`, error);
                        // Return basic election data with empty stats if live stats fail
                        return {
                            ...election,
                            liveStats: {
                                totalVoters: 0,
                                votesCast: 0,
                                turnoutPercentage: 0,
                                status: 'ERROR'
                            }
                        };
                    }
                });

                const statsResults = await Promise.all(statsPromises);
                setElectionStats(statsResults);
            } catch (error) {
                console.error('Failed to fetch live election stats:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchAllLiveStats();

        if (!intervalRef.current) {
            intervalRef.current = setInterval(fetchAllLiveStats, 10000);
        }

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, []);
    
    const getStatusColor = (status) => {
        switch (status) {
            case 'ONGOING': return '#ec4899'; // pink
            case 'COMPLETED_WAITING_FOR_RESULTS': return '#f59e0b'; // amber
            case 'RESULT_PUBLISHED': return '#22c55e'; // green
            case 'UPCOMING': return '#6366f1'; // indigo
            default: return '#6b7280'; // gray
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'ONGOING': return 'Live Now';
            case 'COMPLETED_WAITING_FOR_RESULTS': return 'Completed';
            case 'RESULT_PUBLISHED': return 'Results Published';
            case 'UPCOMING': return 'Upcoming';
            default: return status;
        }
    };

    if (loading) {
        return (
            <div className={styles.loadingContainer}>
                <div className="loader"></div>
                <p>Loading live election statistics...</p>
            </div>
        );
    }

    return (
        <div className={styles.sectionHeader}>
            <div style={{ marginBottom: '2.5rem' }}>
                <h2 className={styles.sectionTitle}>Live Election Dashboard</h2>
                <p className={styles.sectionSubtitle}>Real-time voting statistics and participation data across all your elections.</p>
            </div>

            {electionStats.length === 0 ? (
                <div className="empty-state" style={{ padding: '6rem 2rem', textAlign: 'center' }}>
                    <Activity size={48} style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }} />
                    <h3>No Active Elections</h3>
                    <p style={{ color: 'var(--text-secondary)' }}>Create an election to start monitoring live voting statistics.</p>
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                    gap: '1.5rem'
                }}>
                    {electionStats.map((election) => (
                        <motion.div
                            key={election._id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={styles.card}
                            style={{
                                padding: '1.5rem',
                                border: '1px solid var(--border)',
                                borderRadius: 'var(--radius-md)',
                                background: 'var(--card-bg)'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '600', color: 'var(--text-main)' }}>
                                    {election.name}
                                </h3>
                                <span
                                    style={{
                                        padding: '0.25rem 0.75rem',
                                        borderRadius: 'var(--radius-full)',
                                        background: `${getStatusColor(election.liveStats.status)}20`,
                                        color: getStatusColor(election.liveStats.status),
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        border: `1px solid ${getStatusColor(election.liveStats.status)}40`
                                    }}
                                >
                                    {getStatusText(election.liveStats.status)}
                                </span>
                            </div>

                            <div style={{ marginBottom: '1rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    <Users size={16} style={{ color: 'var(--primary)' }} />
                                    <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Voter Statistics</span>
                                </div>
                                
                                <div style={{ 
                                    display: 'grid', 
                                    gridTemplateColumns: '1fr 1fr', 
                                    gap: '1rem', 
                                    fontSize: '0.875rem',
                                    marginTop: '0.5rem'
                                }}>
                                    <div style={{ 
                                        padding: '0.75rem', 
                                        background: 'var(--background)', 
                                        borderRadius: 'var(--radius-sm)',
                                        textAlign: 'center'
                                    }}>
                                        <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)' }}>
                                            {election.liveStats.totalVoters}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Voters</div>
                                    </div>
                                    
                                    <div style={{ 
                                        padding: '0.75rem', 
                                        background: 'var(--background)', 
                                        borderRadius: 'var(--radius-sm)',
                                        textAlign: 'center'
                                    }}>
                                        <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#22c55e' }}>
                                            {election.liveStats.votesCast}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Votes Cast</div>
                                    </div>
                                </div>
                            </div>

                            <div style={{ marginBottom: '1rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    <TrendingUp size={16} style={{ color: 'var(--primary)' }} />
                                    <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Turnout</span>
                                </div>
                                
                                <div style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'space-between',
                                    padding: '0.75rem',
                                    background: 'var(--background)',
                                    borderRadius: 'var(--radius-sm)'
                                }}>
                                    <div>
                                        <div style={{ fontSize: '1.125rem', fontWeight: '700', color: 'var(--text-main)' }}>
                                            {election.liveStats.turnoutPercentage}%
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Participation Rate</div>
                                    </div>
                                    <div style={{ 
                                        width: '40px', 
                                        height: '40px', 
                                        borderRadius: '50%', 
                                        background: `conic-gradient(${getStatusColor(election.liveStats.status)} ${election.liveStats.turnoutPercentage}%, #e5e7eb ${election.liveStats.turnoutPercentage}%)`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        color: 'var(--text-main)'
                                    }}>
                                        {Math.round(election.liveStats.turnoutPercentage)}
                                    </div>
                                </div>
                            </div>

                            <div style={{ 
                                padding: '0.75rem', 
                                background: 'var(--background-light)', 
                                borderRadius: 'var(--radius-sm)',
                                fontSize: '0.75rem',
                                color: 'var(--text-secondary)'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                                    <span>Remaining:</span>
                                    <span style={{ fontWeight: '600' }}>
                                        {election.liveStats.totalVoters - election.liveStats.votesCast}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Code:</span>
                                    <span style={{ fontWeight: '600', fontFamily: 'monospace' }}>
                                        {election.referralCode}
                                    </span>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default LiveElectionStats;