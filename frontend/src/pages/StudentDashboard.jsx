import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { toast } from 'react-toastify';
import { Clock, CheckCircle, AlertTriangle, Send, BarChart2, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/StudentDashboard.module.css';

const StudentDashboard = () => {
    const { user, logout } = useAuth();
    const [election, setElection] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedVotes, setSelectedVotes] = useState({});
    const [otp, setOtp] = useState('');
    const [voting, setVoting] = useState(false);
    const [showOtpDisplay, setShowOtpDisplay] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        if (user?.electionId) {
            fetchElectionStatus();
        }
    }, [user]);

    const fetchElectionStatus = async () => {
        try {
            const { data } = await api.get(`/election/status/${user.electionId}`);
            setElection(data);
        } catch (error) {
            console.error("Failed to fetch status", error);
            toast.error("Could not load election details");
        } finally {
            setLoading(false);
        }
    };

    const handleVote = async (e) => {
        e.preventDefault();
        const selectedPosts = Object.keys(selectedVotes);
        if (selectedPosts.length === 0 || !otp) {
            toast.warning("Please select at least one candidate and enter OTP");
            return;
        }

        setVoting(true);
        try {
            const votes = selectedPosts.map(postName => ({
                post: postName,
                candidate: selectedVotes[postName]
            }));
            const response = await api.post('/election/batch-vote', {
                electionId: user.electionId,
                votes,
                otp
            });
            setShowOtpDisplay(false);
            toast.success(response.data.message);
            setTimeout(() => { logout(); }, 2000);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Voting failed');
            setVoting(false);
        }
    };

    const handleViewResults = () => { navigate(`/election/${user.electionId}/results`); };

    if (loading) return <div className="loadingContainer"><div className="loader"></div></div>;
    if (!election) return <div className="empty-state">Election not found.</div>;

    const containerVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { staggerChildren: 0.1 } }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0 }
    };

    return (
        <div className={styles.dashboard}>
            <Navbar role="student" />

            <motion.div
                initial="hidden"
                animate="visible"
                variants={containerVariants}
                className={styles.container}
            >
                <motion.div variants={itemVariants} className={styles.titleSection}>
                    <h1 className={styles.pageTitle}>{election.electionName}</h1>
                    <div className={`${styles.statusBadge} ${election.status === 'ONGOING' ? styles.statusOngoing : styles.statusOther}`}>
                        {election.status === 'ONGOING' ? <CheckCircle size={18} /> : <Clock size={18} />}
                        {election.status}
                    </div>
                </motion.div>

                {election.status === 'ONGOING' ? (
                    <div>
                        <AnimatePresence>
                            {showOtpDisplay && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className={styles.otpCard}
                                >
                                    <div className={styles.otpContent}>
                                        <div>
                                            <h3 style={{ fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <ShieldCheck size={20} /> Your Security Token
                                            </h3>
                                            <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                                Use this confidential OTP to authenticate your choices.
                                            </p>
                                        </div>
                                        <div className={styles.otpValue}>
                                            {user.otp || 'CHECK EMAIL'}
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <div className={styles.votingLayout}>
                            <motion.div variants={itemVariants}>
                                {election.posts?.map((post, idx) => (
                                    <div key={idx} className={styles.postCard}>
                                        <h3 className={styles.postTitle}>{post.postName}</h3>
                                        <div className={styles.candidatesGrid}>
                                            {post.candidates.map((candidate, cIdx) => {
                                                const isSelected = selectedVotes[post.postName] === candidate.name;
                                                return (
                                                    <motion.div
                                                        key={cIdx}
                                                        whileHover={{ y: -5 }}
                                                        whileTap={{ scale: 0.98 }}
                                                        onClick={() => {
                                                            setSelectedVotes(prev => ({ ...prev, [post.postName]: candidate.name }));
                                                        }}
                                                        className={`${styles.candidateOption} ${isSelected ? styles.candidateSelected : ''}`}
                                                    >
                                                        <div className={styles.candidateName}>{candidate.name}</div>
                                                        <AnimatePresence>
                                                            {isSelected && (
                                                                <motion.div
                                                                    initial={{ opacity: 0, y: 5 }}
                                                                    animate={{ opacity: 1, y: 0 }}
                                                                    className={styles.selectedLabel}
                                                                >
                                                                    Confirmed Choice
                                                                </motion.div>
                                                            )}
                                                        </AnimatePresence>
                                                    </motion.div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </motion.div>

                            <motion.div variants={itemVariants} className={styles.votingSidebar}>
                                <h3 style={{ fontWeight: 800, marginBottom: '1.5rem', letterSpacing: '-0.02em' }}>Final Review</h3>

                                {Object.keys(selectedVotes).length === 0 ? (
                                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem 1rem', background: 'var(--background)', borderRadius: '12px' }}>
                                        Select candidates to prepare your ballot.
                                    </div>
                                ) : (
                                    <form onSubmit={handleVote}>
                                        <div className={styles.confirmationBox}>
                                            {Object.entries(selectedVotes).map(([postName, candidateName]) => (
                                                <div key={postName} style={{ marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                                                    <div style={{ fontWeight: 800, color: 'var(--primary)' }}>{candidateName}</div>
                                                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{postName}</div>
                                                </div>
                                            ))}
                                        </div>

                                        <div style={{ marginBottom: '1.5rem' }}>
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--text-secondary)' }}>AUTHENTICATION OTP</label>
                                            <input
                                                type="password"
                                                className="form-input"
                                                value={otp}
                                                onChange={e => setOtp(e.target.value)}
                                                placeholder="••••••"
                                                required
                                                style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '0.3rem' }}
                                            />
                                        </div>

                                        <div className={styles.warningBox}>
                                            <AlertTriangle size={18} />
                                            <span>This action is final and recorded securely.</span>
                                        </div>

                                        <button
                                            type="submit"
                                            className="btn btn-primary btn-large"
                                            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                                            disabled={voting}
                                        >
                                            {voting ? 'Recording Votes...' : 'Cast Official Ballot'} <Send size={18} />
                                        </button>
                                    </form>
                                )}
                            </motion.div>
                        </div>
                    </div>
                ) : (
                    <motion.div variants={itemVariants} className={styles.inactiveCard}>
                        <Clock size={48} color="var(--primary)" style={{ marginBottom: '1.5rem' }} />
                        <h2 style={{ fontWeight: 800 }}>Election Status: {election.status}</h2>
                        <p style={{ color: 'var(--text-secondary)', margin: '1rem 0 2rem 0' }}>
                            Begins: {new Date(election.startTime).toLocaleString()} <br />
                            Deadline: {new Date(election.endTime).toLocaleString()}
                        </p>
                        <button className="btn btn-primary btn-large" onClick={handleViewResults}>
                            <BarChart2 size={18} style={{ marginRight: '8px' }} /> Analyze Results
                        </button>
                    </motion.div>
                )}
            </motion.div>
        </div>
    );
};

export default StudentDashboard;
