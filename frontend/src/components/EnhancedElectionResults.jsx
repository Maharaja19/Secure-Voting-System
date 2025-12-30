import { useEffect, useState, useRef } from 'react';
import api from '../services/api';
import { Trophy, BarChart2, Award, Clock, Users, TrendingUp } from 'lucide-react';
import PropTypes from 'prop-types';
import { motion, AnimatePresence, animate } from 'framer-motion';
import confetti from 'canvas-confetti';
import styles from '../styles/Election.module.css';
import CountdownTimer from './CountdownTimer';
import { useAuth } from '../context/AuthContext';

const CountUp = ({ to }) => {
    const nodeRef = useRef();
    useEffect(() => {
        const node = nodeRef.current;
        const controls = animate(0, to, {
            duration: 2,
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

const EnhancedElectionResults = ({ electionId }) => {
    const [data, setData] = useState(null);
    const [electionDetails, setElectionDetails] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [electionStatus, setElectionStatus] = useState('LOADING'); // LOADING, UPCOMING, COUNTDOWN, PUBLISHED
    const [showConfetti, setShowConfetti] = useState(false);
    const { role } = useAuth();

    // Ref for the confetti container or trigger
    const resultsRef = useRef(null);

    useEffect(() => {
        const fetchResults = async () => {
            try {
                console.log('Fetching results for election:', electionId);
                // First get election details to check status
                const electionResponse = await api.get(`/election/${electionId}/status`);
                console.log('Election status response:', electionResponse.data);
                setElectionDetails(electionResponse.data);

                const now = new Date();
                const startTime = new Date(electionResponse.data.startTime);
                const endTime = new Date(electionResponse.data.endTime);
                const resultTime = new Date(electionResponse.data.resultTime);
                
                console.log('Time comparison:', {
                    now: now.toISOString(),
                    startTime: startTime.toISOString(),
                    endTime: endTime.toISOString(),
                    resultTime: resultTime.toISOString(),
                    votingEnded: now > endTime,
                    resultsPublished: now >= resultTime
                });

                // Determine election status
                if (now < startTime) {
                    console.log('Status: UPCOMING');
                    setElectionStatus('UPCOMING');
                } else if (now >= startTime && now <= endTime) {
                    console.log('Status: LIVE');
                    setElectionStatus('LIVE');
                } else if (now > endTime && now < resultTime) {
                    console.log('Status: COUNTDOWN');
                    setElectionStatus('COUNTDOWN');
                } else {
                    console.log('Status: PUBLISHED - Fetching results...');
                    setElectionStatus('PUBLISHED');
                    // Try authenticated endpoint first, fall back to public endpoint
                    let resultsResponse;
                    try {
                        // Try to get detailed analytics for faculty users to see voter participation
                        if (role === 'faculty') {
                            resultsResponse = await api.get(`/election/${electionId}/detailed-analytics`);
                        } else {
                            resultsResponse = await api.get(`/election/${electionId}/results`);
                        }
                        console.log('Successfully fetched from authenticated endpoint');
                    } catch (authError) {
                        console.error('Authenticated request failed:', authError);
                        // If authenticated request fails, try the public endpoint
                        if (authError.response?.status === 401 || authError.response?.status === 403) {
                            try {
                                resultsResponse = await api.get(`/election/${electionId}/published-results`);
                                console.log('Successfully fetched from public endpoint');
                            } catch (publicError) {
                                console.error('Public endpoint also failed:', publicError);
                                throw publicError; // Throw the public endpoint error to be caught by the outer catch block
                            }
                        } else {
                            throw authError; // Re-throw if it's a different error
                        }
                    }
                    console.log('Results data:', resultsResponse.data);
                    setData(resultsResponse.data);
                    triggerConfetti();
                }
            } catch (err) {
                console.error('Error fetching results:', err);
                console.error('Error details:', {
                    message: err.message,
                    response: err.response?.data,
                    status: err.response?.status
                });
                if (err.response && err.response.status === 403) {
                    setError('Results are not published yet.');
                } else if (err.response && err.response.status === 404) {
                    setError('Election not found.');
                } else {
                    setError('Failed to load results.');
                }
            } finally {
                setLoading(false);
                setElectionStatus(prevStatus => prevStatus === 'LOADING' ? 'UPCOMING' : prevStatus);
            }
        };

        fetchResults();

        // Set up timer to update status periodically
        const timer = setInterval(async () => {
            if (electionDetails) {
                const now = new Date();
                const resultTime = new Date(electionDetails.resultTime);

                // Check if it's time to publish results
                if (now >= resultTime && electionStatus === 'COUNTDOWN') {
                    try {
                        setElectionStatus('PUBLISHED');
                        // Try authenticated endpoint first, fall back to public endpoint
                        let resultsResponse;
                        try {
                            // Try to get detailed analytics for faculty users to see voter participation
                            if (role === 'faculty') {
                                resultsResponse = await api.get(`/election/${electionId}/detailed-analytics`);
                            } else {
                                resultsResponse = await api.get(`/election/${electionId}/results`);
                            }
                        } catch (authError) {
                            console.error('Authenticated request failed in timer:', authError);
                            // If authenticated request fails, try the public endpoint
                            if (authError.response?.status === 401 || authError.response?.status === 403) {
                                try {
                                    resultsResponse = await api.get(`/election/${electionId}/published-results`);
                                    console.log('Successfully fetched from public endpoint in timer');
                                } catch (publicError) {
                                    console.error('Public endpoint also failed in timer:', publicError);
                                    setError('Failed to load results.');
                                    return;
                                }
                            } else {
                                setError('Failed to load results.');
                                console.error('Error fetching results after timer:', authError);
                                return;
                            }
                        }
                        setData(resultsResponse.data);
                        triggerConfetti();
                    } catch (err) {
                        setError('Failed to load results.');
                        console.error('Error fetching results after timer:', err);
                    }
                } else if (electionStatus === 'PUBLISHED' && role === 'faculty') {
                    // For published results, continue polling for detailed analytics updates
                    try {
                        const resultsResponse = await api.get(`/election/${electionId}/detailed-analytics`);
                        setData(resultsResponse.data);
                    } catch (err) {
                        console.error('Error refreshing detailed analytics:', err);
                    }
                }
            }
        }, 10000); // Poll every 10 seconds for updates when results are published

        return () => clearInterval(timer);
    }, [electionId, electionDetails, electionStatus]);

    const triggerConfetti = () => {
        if (!showConfetti) {
            setShowConfetti(true);
            const duration = 5 * 1000;
            const animationEnd = Date.now() + duration;
            const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

            const randomInRange = (min, max) => Math.random() * (max - min) + min;

            const interval = setInterval(function () {
                const timeLeft = animationEnd - Date.now();

                if (timeLeft <= 0) {
                    return clearInterval(interval);
                }

                const particleCount = 50 * (timeLeft / duration);
                // since particles fall down, start a bit higher than random
                confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
                confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
            }, 250);
        }
    };



    if (loading || electionStatus === 'LOADING') return (
        <div className={styles.loadingContainer}>
            <div className="loader"></div>
            <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
            >
                Loading election details...
            </motion.p>
        </div>
    );

    if (error) {
        return (
            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card"
                style={{ textAlign: 'center', padding: '3rem' }}
            >
                <div style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
                    <BarChart2 size={64} />
                </div>
                <h3>Stay Tuned</h3>
                <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
            </motion.div>
        );
    }

    // Show countdown timer
    if (electionStatus === 'COUNTDOWN' && electionDetails) {
        return (
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={styles.resultsCard}
                style={{ textAlign: 'center' }}
            >
                <Clock size={48} style={{ color: 'var(--primary)', margin: '0 auto 1.5rem' }} />
                <h2 style={{ marginBottom: '1rem' }}>Election Completed</h2>
                <p style={{ marginBottom: '2.5rem', color: 'var(--text-secondary)' }}>
                    Tallying the votes. Results will be revealed in:
                </p>
    
                <div style={{ marginBottom: '3rem' }}>
                    <CountdownTimer
                        targetDate={electionDetails.resultTime}
                        label="Until Results"
                    />
                </div>
    
                <div className={styles.statsGrid}>
                    <div className={styles.statCard}>
                        <Users size={32} className={styles.statIcon} />
                        <h3>Massive Participation</h3>
                        <p style={{ color: 'var(--text-secondary)' }}>A new record of voters participated in this election!</p>
                    </div>
                    <div className={styles.statCard}>
                        <TrendingUp size={32} className={styles.statIcon} />
                        <h3>Verified & Secure</h3>
                        <p style={{ color: 'var(--text-secondary)' }}>Every vote has been cryptographically secured.</p>
                    </div>
                </div>
            </motion.div>
        );
    }

    // Show upcoming election details
    if (electionStatus === 'UPCOMING' && electionDetails) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.resultsCard}
            >
                <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                    <motion.div
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ duration: 2, repeat: Infinity }}
                        style={{ margin: '0 auto 1.5rem', color: 'var(--primary)' }}
                    >
                        <BarChart2 size={64} />
                    </motion.div>
                    <h2 style={{ fontSize: '2rem' }}>Election Coming Soon</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        The election has not started yet. Please check back at the scheduled time.
                    </p>
                </div>

                <div className={styles.postsResults}>
                    {electionDetails.posts?.map((post, index) => (
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className={styles.postResults}
                        >
                            <h3 className={styles.postTitle}>{post.postName}</h3>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1rem' }}>
                                {post.candidates?.map((candidate, cIndex) => (
                                    <span
                                        key={cIndex}
                                        style={{
                                            padding: '0.6rem 1.2rem',
                                            background: 'var(--background)',
                                            borderRadius: 'var(--radius-full)',
                                            border: '1px solid var(--border)',
                                            fontSize: '0.9rem',
                                            fontWeight: '600'
                                        }}
                                    >
                                        {candidate.name}
                                    </span>
                                ))}
                            </div>
                        </motion.div>
                    ))}
                </div>

                <div className={styles.statsGrid}>
                    <div className={styles.statCard}>
                        <Clock size={32} className={styles.statIcon} />
                        <h3>Starts At</h3>
                        <p style={{ fontSize: '0.9rem' }}>{new Date(electionDetails.startTime).toLocaleString()}</p>
                    </div>
                    <div className={styles.statCard}>
                        <Users size={32} className={styles.statIcon} />
                        <h3>Prepare Your Choice</h3>
                        <p style={{ fontSize: '0.9rem' }}>Review all candidates before the election starts.</p>
                    </div>
                </div>
            </motion.div>
        );
    }

    // Show live election details
    if (electionStatus === 'LIVE' && electionDetails) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.resultsCard}
            >
                <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                    <motion.div
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ duration: 2, repeat: Infinity }}
                        style={{ margin: '0 auto 1.5rem', color: 'var(--primary)' }}
                    >
                        <BarChart2 size={64} />
                    </motion.div>
                    <h2 style={{ fontSize: '2rem' }}>Election In Progress</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        Voting is live. Results will be available after the deadline.
                    </p>
                </div>

                <div className={styles.postsResults}>
                    {electionDetails.posts?.map((post, index) => (
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className={styles.postResults}
                        >
                            <h3 className={styles.postTitle}>{post.postName}</h3>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1rem' }}>
                                {post.candidates?.map((candidate, cIndex) => (
                                    <span
                                        key={cIndex}
                                        style={{
                                            padding: '0.6rem 1.2rem',
                                            background: 'var(--background)',
                                            borderRadius: 'var(--radius-full)',
                                            border: '1px solid var(--border)',
                                            fontSize: '0.9rem',
                                            fontWeight: '600'
                                        }}
                                    >
                                        {candidate.name}
                                    </span>
                                ))}
                            </div>
                        </motion.div>
                    ))}
                </div>

                <div className={styles.statsGrid}>
                    <div className={styles.statCard}>
                        <Clock size={32} className={styles.statIcon} />
                        <h3>Ends At</h3>
                        <p style={{ fontSize: '0.9rem' }}>{new Date(electionDetails.endTime).toLocaleString()}</p>
                    </div>
                    <div className={styles.statCard}>
                        <Users size={32} className={styles.statIcon} />
                        <h3>Cast Your Vote</h3>
                        <p style={{ fontSize: '0.9rem' }}>Participate in the democratic process.</p>
                    </div>
                </div>
            </motion.div>
        );
    }

    // Show actual results
    if (electionStatus === 'PUBLISHED' && data) {
        // Handle both regular results and detailed analytics
        const postsData = data.posts || data.detailedResults;
        const electionName = data.election || data.electionName;
        const voterStats = data.voterStatistics;
        
        return (
            <motion.div
                ref={resultsRef}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className={styles.resultsCard}
            >
                <div className={styles.resultsHeader}>
                    <motion.h2
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className={styles.resultsTitle}
                    >
                        {electionName}
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                        className={styles.resultsSubtitle}
                    >
                        Official Election Declaration
                    </motion.p>
                </div>

                {/* Voter Statistics for Faculty */}
                {voterStats && (
                    <div style={{
                        marginBottom: '2rem',
                        padding: '1.5rem',
                        background: 'var(--background)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)'
                    }}>
                        <h3 style={{ marginBottom: '1rem', fontSize: '1.25rem', color: 'var(--text-main)' }}>Voter Participation</h3>
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                            gap: '1rem'
                        }}>
                            <div style={{
                                padding: '1rem',
                                background: 'var(--card-bg)',
                                borderRadius: 'var(--radius-sm)',
                                textAlign: 'center'
                            }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--primary)' }}>
                                    {voterStats.totalVoters}
                                </div>
                                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Total Voters</div>
                            </div>
                            <div style={{
                                padding: '1rem',
                                background: 'var(--card-bg)',
                                borderRadius: 'var(--radius-sm)',
                                textAlign: 'center'
                            }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--success)' }}>
                                    {voterStats.votesCast}
                                </div>
                                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Votes Cast</div>
                            </div>
                            <div style={{
                                padding: '1rem',
                                background: 'var(--card-bg)',
                                borderRadius: 'var(--radius-sm)',
                                textAlign: 'center'
                            }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--info)' }}>
                                    {voterStats.turnoutPercentage}%
                                </div>
                                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Turnout Rate</div>
                            </div>
                            <div style={{
                                padding: '1rem',
                                background: 'var(--card-bg)',
                                borderRadius: 'var(--radius-sm)',
                                textAlign: 'center'
                            }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--warning)' }}>
                                    {voterStats.notVotedCount}
                                </div>
                                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Did Not Vote</div>
                            </div>
                        </div>
                    </div>
                )}

                <div className={styles.postsResults}>
                    {postsData && postsData.map((post, postIndex) => {
                        // Handle different data structures
                        const candidates = post.candidates || post;
                        const postName = post.postName || (postIndex === 0 ? 'Results' : `Post ${postIndex + 1}`);
                        
                        const maxVotes = Math.max(...candidates.map(c => c.votes || c.votes || 0));
                        const totalVotes = candidates.reduce((sum, c) => sum + (c.votes || 0), 0);
                        const winner = candidates.find(c => (c.votes || 0) === maxVotes && maxVotes > 0);

                        return (
                            <motion.div
                                key={postIndex}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.4 + (postIndex * 0.2) }}
                                className={styles.postResults}
                            >
                                <div className={styles.postHeader}>
                                    <h3 className={styles.postTitle}>{postName}</h3>
                                    <AnimatePresence>
                                        {winner && (
                                            <motion.div
                                                initial={{ opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                className={styles.winnerBadge}
                                            >
                                                <Award size={16} /> Elected: {winner.name}
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>

                                <div className={styles.candidatesList}>
                                    {candidates
                                        .sort((a, b) => (b.votes || 0) - (a.votes || 0))
                                        .map((candidate, idx) => {
                                            const isWinner = (candidate.votes || 0) === maxVotes && maxVotes > 0;
                                            const percentage = totalVotes > 0 ? ((candidate.votes || 0) / totalVotes * 100).toFixed(1) : 0;

                                            return (
                                                <motion.div
                                                    key={candidate._id || idx}
                                                    layout
                                                    initial={{ opacity: 0, y: 10 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{ delay: 0.6 + (idx * 0.1) }}
                                                    className={`${styles.candidateResult} ${isWinner ? styles.candidateResultWinner : ''}`}
                                                >
                                                    <div className={styles.candidateInfo}>
                                                        <div className={`${styles.candidateRank} ${isWinner ? styles.candidateRankWinner : ''}`}>
                                                            {idx + 1}
                                                        </div>
                                                        <div className={styles.candidateName}>
                                                            {candidate.name}
                                                            {isWinner && (
                                                                <motion.div
                                                                    animate={{ rotate: [0, -10, 10, -10, 10, 0], scale: [1, 1.2, 1] }}
                                                                    transition={{ duration: 2, repeat: Infinity, delay: 1 }}
                                                                >
                                                                    <Trophy size={18} className={styles.winnerTrophy} />
                                                                </motion.div>
                                                            )}
                                                        </div>
                                                        <div className={styles.candidateVotes}>
                                                            <span className={styles.voteCount}>
                                                                <CountUp to={candidate.votes || 0} />
                                                            </span>
                                                            <span className={styles.votePercentage}>{percentage}%</span>
                                                        </div>
                                                    </div>

                                                    <div className={styles.progressBar}>
                                                        <motion.div
                                                            initial={{ width: 0 }}
                                                            animate={{ width: `${percentage}%` }}
                                                            transition={{ duration: 1.5, ease: "easeOut", delay: 1 + (idx * 0.1) }}
                                                            className={`${styles.progressFill} ${isWinner ? styles.progressFillWinner : ''}`}
                                                        />
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </motion.div>
        );
    }

    return null;
};



EnhancedElectionResults.propTypes = {
    electionId: PropTypes.string.isRequired
};

export default EnhancedElectionResults;