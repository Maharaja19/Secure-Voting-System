import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { toast } from 'react-toastify';
import { Clock, CheckCircle, AlertTriangle, Send, BarChart2, ShieldCheck, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import styles from '../styles/StudentDashboard.module.css';
import CountdownTimer from '../components/CountdownTimer';

const toIST = (date) => {
  const d = new Date(date?.$date || date);
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
};

const StudentDashboard = () => {
    const { user, logout } = useAuth();
    const [election, setElection] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedVotes, setSelectedVotes] = useState({});
    const [otp, setOtp] = useState('');
    const [voting, setVoting] = useState(false);
    const [showOtpDisplay, setShowOtpDisplay] = useState(true);
    const [voteSuccess, setVoteSuccess] = useState(false);
    
    // Check if user has already voted (view-only mode)
    const alreadyVoted = user?.alreadyVoted || user?.allowViewOnly || false;
    const navigate = useNavigate();

    const getElectionStatus = (election) => {
        const now = toIST(new Date());
        const start = toIST(election.startTime);
        const end = toIST(election.endTime);
        const result = toIST(election.resultTime);

        if (now < start) return 'UPCOMING';
        if (now >= start && now <= end) return 'LIVE';
        if (now > end && now < result) return 'ENDED';
        return 'RESULT_PUBLISHED';
    };

    useEffect(() => {
        if (user?.electionId) {
            fetchElectionStatus();
            
            // Set up interval to refresh election status every 30 seconds to keep time in sync
            const interval = setInterval(() => {
                fetchElectionStatus();
            }, 30000); // 30 seconds
            
            // Cleanup interval on component unmount
            return () => clearInterval(interval);
        }
    }, [user]);

    const fetchElectionStatus = async () => {
        try {
            // Use the status endpoint to get the most up-to-date election status
            const { data } = await api.get(`/election/${user.electionId}/status`);
            // Map the response to match the expected election structure
            setElection({
                ...data,
                electionName: data.electionName,
                posts: data.posts // This will contain posts without vote counts for security
            });
        } catch (error) {
            console.error("Failed to fetch status", error);
            toast.error("Could not load election details");
        } finally {
            // Only set loading to false on initial load, not on refreshes
            if (loading) {
                setLoading(false);
            }
        }
    };

    const handleVote = async (e) => {
        e.preventDefault();
        const selectedPosts = Object.keys(selectedVotes);
        if (selectedPosts.length === 0 || !otp) {
            toast.warning("Please select at least one candidate and enter OTP");
            return;
        }

        // First, check the current election status in real-time before voting
        try {
            const statusResponse = await api.get(`/election/${user.electionId}/status`);
            const currentStatus = statusResponse.data.status;
            
            if (currentStatus !== 'LIVE') {
                toast.error(`Election status is ${currentStatus}, voting is not allowed. Please refresh the page to see the latest status.`);
                setVoting(false);
                return;
            }
        } catch (statusError) {
            console.error('Failed to check election status:', statusError);
            toast.error('Unable to verify election status. Please try again.');
            setVoting(false);
            return;
        }

        setVoting(true);
        try {
            const votes = selectedPosts.map(postName => ({
                post: postName,
                candidate: selectedVotes[postName]
            }));
            await api.post('/election/batch-vote', {
                electionId: user.electionId,
                votes,
                otp
            });
            setShowOtpDisplay(false);

            // Success Animation
            setVoteSuccess(true);
            confetti({
                particleCount: 150,
                spread: 60,
                origin: { y: 0.6 },
                colors: ['#22c55e', '#ffffff'] // Green and White
            });

            // toast.success(response.data.message); // Optional if showing modal
            setTimeout(() => { logout(); }, 3000);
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

    if (voteSuccess) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.dashboard}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column' }}
            >
                <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                    style={{ background: 'var(--card-bg)', padding: '3rem', borderRadius: '24px', textAlign: 'center', maxWidth: '500px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)' }}
                >
                    <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.2, type: "spring" }}
                        style={{ margin: '0 auto 2rem auto', width: '80px', height: '80px', background: '#22c55e', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <CheckCircle size={40} color="white" />
                    </motion.div>
                    <h1 style={{ marginBottom: '1rem', fontWeight: 800 }}>Vote Recorded!</h1>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                        Your ballot has been securely encrypted and stored. Thank you for participating in the democratic process.
                    </p>
                    <div className="loader" style={{ margin: '0 auto' }}></div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '1rem' }}>Logging out securely...</p>
                </motion.div>
            </motion.div>
        );
    }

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
                    <div className={`${styles.statusBadge} ${getElectionStatus(election) === 'LIVE' ? styles.statusOngoing : styles.statusOther}`}>
                        {getElectionStatus(election) === 'LIVE' ? <CheckCircle size={18} /> : <Clock size={18} />}
                        {getElectionStatus(election)}
                    </div>
                </motion.div>

                {getElectionStatus(election) === 'LIVE' ? (
                    <div>
                        <AnimatePresence>
                            {showOtpDisplay && user.message && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className={styles.otpCard}
                                >
                                    <div className={styles.otpContent}>
                                        <div>
                                            <h3 style={{ fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                {alreadyVoted ? (
                                                    <>
                                                        <ShieldCheck size={20} /> View-Only Mode
                                                    </>
                                                ) : (
                                                    <>
                                                        <ShieldCheck size={20} /> Check Your Email
                                                    </>
                                                )}
                                            </h3>
                                            <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                                {alreadyVoted 
                                                    ? 'You have already voted in this election. View-only access enabled.'
                                                    : user.message}
                                            </p>
                                            {!alreadyVoted && (
                                                <p style={{ margin: '12px 0 0 0', color: 'var(--primary)', fontSize: '0.85rem', fontWeight: 600 }}>
                                                    🕒 Your OTP expires in 10 minutes
                                                </p>
                                            )}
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
                                                            if (!alreadyVoted) {
                                                                setSelectedVotes(prev => ({ ...prev, [post.postName]: candidate.name }));
                                                            }
                                                        }}
                                                        className={`${styles.candidateOption} ${isSelected ? styles.candidateSelected : ''}`}
                                                        layout
                                                        transition={{ layout: { duration: 0.2 } }}
                                                        style={{
                                                            boxShadow: isSelected ? '0 8px 24px -6px rgba(var(--primary-rgb), 0.4)' : 'none'
                                                        }}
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
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--text-secondary)' }}>
                                                {alreadyVoted 
                                                    ? 'OTP NOT REQUIRED - View-Only Mode' 
                                                    : 'ENTER OTP FROM EMAIL'}
                                            </label>
                                            <motion.input
                                                whileFocus={alreadyVoted ? {} : { scale: 1.05, borderColor: 'var(--primary)' }}
                                                type="text"
                                                className="form-input"
                                                value={alreadyVoted ? 'N/A' : otp}
                                                onChange={e => !alreadyVoted && setOtp(e.target.value)}
                                                placeholder={alreadyVoted ? 'N/A' : 'Enter 6-digit code'}
                                                required={!alreadyVoted}
                                                maxLength={6}
                                                disabled={alreadyVoted}
                                                style={{ 
                                                    textAlign: 'center', 
                                                    fontSize: '1.5rem', 
                                                    letterSpacing: '0.3rem', 
                                                    transition: 'all 0.2s',
                                                    backgroundColor: alreadyVoted ? '#f8fafc' : 'white'
                                                }}
                                            />
                                        </div>

                                        <div className={styles.warningBox}>
                                            <AlertTriangle size={18} />
                                            <span>
                                                {alreadyVoted 
                                                    ? 'You have already voted. This is view-only mode.'
                                                    : 'Your vote is final and cannot be changed.'}
                                            </span>
                                        </div>

                                        <motion.button
                                            whileHover={!voting ? { scale: 1.02 } : {}}
                                            whileTap={!voting ? { scale: 0.98 } : {}}
                                            type="submit"
                                            className="btn btn-primary btn-large"
                                            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', position: 'relative', overflow: 'hidden' }}
                                            disabled={voting || alreadyVoted}
                                        >
                                            <AnimatePresence mode="wait">
                                                {voting ? (
                                                    <motion.div
                                                        key="sending"
                                                        initial={{ y: 20, opacity: 0 }}
                                                        animate={{ y: 0, opacity: 1 }}
                                                        exit={{ y: -20, opacity: 0 }}
                                                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                                                    >
                                                        <Lock size={18} className="spin-slow" /> Encrypting & Submitting...
                                                    </motion.div>
                                                ) : (
                                                    <motion.div
                                                        key="idle"
                                                        initial={{ y: 20, opacity: 0 }}
                                                        animate={{ y: 0, opacity: 1 }}
                                                        exit={{ y: -20, opacity: 0 }}
                                                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                                                    >
                                                        {alreadyVoted 
                                                            ? 'View-Only Mode' 
                                                            : 'Submit My Votes'} <Send size={18} />
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </motion.button>
                                    </form>
                                )}
                            </motion.div>
                        </div>
                    </div>
                ) : (
                    <motion.div variants={itemVariants} className={styles.inactiveCard}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.5rem' }}>
                            <Clock size={48} color="var(--primary)" />
                            <div>
                                <h2 style={{ fontWeight: 800, textAlign: 'center' }}>Election Status: {getElectionStatus(election)}</h2>
                                <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                                    {getElectionStatus(election) === 'UPCOMING' && (
                                        <CountdownTimer
                                            targetDate={election.startTime}
                                            label="Until Start"
                                        />
                                    )}
                                    {getElectionStatus(election) === 'ENDED' && (
                                        <CountdownTimer
                                            targetDate={election.resultTime}
                                            label="Until Results"
                                        />
                                    )}
                                </div>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                                <p style={{ color: 'var(--text-secondary)', margin: '1rem 0' }}>
                                    {getElectionStatus(election) === 'UPCOMING' && 'Election has not started yet. Voting will open at the scheduled time.'}
                                    {getElectionStatus(election) === 'ENDED' && 'Election has ended. Results will be published at the scheduled time.'}
                                    {getElectionStatus(election) === 'RESULT_PUBLISHED' && 'Results are now available.'}
                                </p>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                    Start: {new Date(election.startTime).toLocaleString()} <br />
                                    End: {new Date(election.endTime).toLocaleString()}
                                </p>
                            </div>
                            <button 
                                className="btn btn-primary btn-large" 
                                onClick={handleViewResults}
                                disabled={getElectionStatus(election) !== 'RESULT_PUBLISHED'}
                            >
                                <BarChart2 size={18} style={{ marginRight: '8px' }} /> View Results
                            </button>
                        </div>
                    </motion.div>
                )}
            </motion.div>
        </div>
    );
};

export default StudentDashboard;
