import { useEffect, useState, useRef } from 'react';
import api from '../services/api';
import { Trophy, BarChart2, Award, Clock, Users, TrendingUp } from 'lucide-react';
import PropTypes from 'prop-types';
import { motion, AnimatePresence, animate } from 'framer-motion';
import confetti from 'canvas-confetti';
import styles from '../styles/Election.module.css';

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
    const [timeLeft, setTimeLeft] = useState(null);
    const [electionStatus, setElectionStatus] = useState('ONGOING'); // ONGOING, COUNTDOWN, PUBLISHED
    const [showConfetti, setShowConfetti] = useState(false);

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
                const endTime = new Date(electionResponse.data.endTime);
                const resultTime = new Date(electionResponse.data.resultTime);
                
                console.log('Time comparison:', {
                    now: now.toISOString(),
                    endTime: endTime.toISOString(),
                    resultTime: resultTime.toISOString(),
                    votingEnded: now > endTime,
                    resultsPublished: now >= resultTime
                });

                // Determine election status
                if (now < endTime) {
                    console.log('Status: ONGOING');
                    setElectionStatus('ONGOING');
                } else if (now >= endTime && now < resultTime) {
                    console.log('Status: COUNTDOWN');
                    setElectionStatus('COUNTDOWN');
                    const diff = resultTime - now;
                    setTimeLeft(diff);
                } else {
                    console.log('Status: PUBLISHED - Fetching results...');
                    setElectionStatus('PUBLISHED');
                    const resultsResponse = await api.get(`/election/${electionId}/results`);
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
                } else {
                    setError('Failed to load results.');
                }
            } finally {
                setLoading(false);
            }
        };

        fetchResults();

        const timer = setInterval(() => {
            if (electionDetails) {
                const now = new Date();
                const resultTime = new Date(electionDetails.resultTime);

                if (electionStatus === 'COUNTDOWN') {
                    const diff = resultTime - now;
                    if (diff <= 0) {
                        setElectionStatus('PUBLISHED');
                        api.get(`/election/${electionId}/results`)
                            .then(response => {
                                setData(response.data);
                                triggerConfetti();
                            })
                            .catch(err => setError('Failed to load results.'));
                    } else {
                        setTimeLeft(diff);
                    }
                }
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [electionId, electionStatus, electionDetails]);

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

    const formatTimeLeft = (milliseconds) => {
        const totalSeconds = Math.floor(milliseconds / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        return {
            h: hours.toString().padStart(2, '0'),
            m: minutes.toString().padStart(2, '0'),
            s: seconds.toString().padStart(2, '0')
        };
    };

    if (loading) return (
        <div className={styles.loadingContainer}>
            <div className="loader"></div>
            <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
            >
                Calculating results...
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
    if (electionStatus === 'COUNTDOWN' && timeLeft !== null) {
        const time = formatTimeLeft(timeLeft);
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

                <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginBottom: '3rem' }}>
                    {[
                        { label: 'Hours', value: time.h },
                        { label: 'Minutes', value: time.m },
                        { label: 'Seconds', value: time.s }
                    ].map((item, i) => (
                        <div key={i} style={{
                            background: 'var(--background)',
                            padding: '1.5rem',
                            borderRadius: 'var(--radius-lg)',
                            minWidth: '100px',
                            border: '1px solid var(--border)'
                        }}>
                            <div style={{ fontSize: '2.5rem', fontWeight: '800', color: 'var(--primary)' }}>{item.value}</div>
                            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)' }}>{item.label}</div>
                        </div>
                    ))}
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

    // Show ongoing election details
    if (electionStatus === 'ONGOING' && electionDetails) {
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
                        Voting is live. Results will be available immediately after the deadline.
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
                        <h3>Closing Soon</h3>
                        <p style={{ fontSize: '0.9rem' }}>Ends: {new Date(electionDetails.endTime).toLocaleString()}</p>
                    </div>
                    <div className={styles.statCard}>
                        <ShieldAlert size={32} className={styles.statIcon} />
                        <h3>Vote Intelligently</h3>
                        <p style={{ fontSize: '0.9rem' }}>Read candidate manifestos before casting your vote.</p>
                    </div>
                </div>
            </motion.div>
        );
    }

    // Show actual results
    if (electionStatus === 'PUBLISHED' && data) {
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
                        {data.election}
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

                <div className={styles.postsResults}>
                    {data.posts.map((post, postIndex) => {
                        const maxVotes = Math.max(...post.candidates.map(c => c.votes));
                        const totalVotes = post.candidates.reduce((sum, c) => sum + c.votes, 0);
                        const winner = post.candidates.find(c => c.votes === maxVotes && maxVotes > 0);

                        return (
                            <motion.div
                                key={postIndex}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.4 + (postIndex * 0.2) }}
                                className={styles.postResults}
                            >
                                <div className={styles.postHeader}>
                                    <h3 className={styles.postTitle}>{post.postName}</h3>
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
                                    {post.candidates
                                        .sort((a, b) => b.votes - a.votes)
                                        .map((candidate, idx) => {
                                            const isWinner = candidate.votes === maxVotes && maxVotes > 0;
                                            const percentage = totalVotes > 0 ? ((candidate.votes / totalVotes) * 100).toFixed(1) : 0;

                                            return (
                                                <motion.div
                                                    key={candidate._id}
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
                                                                <CountUp to={candidate.votes} />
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

// Simple Shield icon since lucide-react might not have ShieldAlert as named here or for simplicity
const ShieldAlert = ({ size, className }) => (
    <div className={className}>
        <TrendingUp size={size} />
    </div>
);

EnhancedElectionResults.propTypes = {
    electionId: PropTypes.string.isRequired
};

export default EnhancedElectionResults;