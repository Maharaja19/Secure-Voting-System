import { useState } from 'react';
import PropTypes from 'prop-types';
import api from '../services/api';
import { toast } from 'react-toastify';
import { Plus, Trash2, Save, FileText, Users, Calendar, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import styles from '../styles/CreateElectionForm.module.css';
import { istInputToUTC, getISTNowInput } from '../utils/timeUtilsFrontend';

const CreateElectionForm = ({ onSuccess }) => {
    const [formData, setFormData] = useState({
        name: '',
        organization: '',
        allowedDomain: 'institution.edu',
        startTime: '',
        endTime: '',
        resultTime: '',
    });

    const [posts, setPosts] = useState([{ postName: '', candidates: [''] }]);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [isSuccess, setIsSuccess] = useState(false);

    const handlePostChange = (index, value) => {
        const newPosts = [...posts];
        newPosts[index].postName = value;
        setPosts(newPosts);
        if (errors[`post-${index}`]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[`post-${index}`];
                return newErrors;
            });
        }
    };

    const handleCandidateChange = (postIndex, candidateIndex, value) => {
        const newPosts = [...posts];
        newPosts[postIndex].candidates[candidateIndex] = value;
        setPosts(newPosts);
        if (errors[`candidate-${postIndex}-${candidateIndex}`]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[`candidate-${postIndex}-${candidateIndex}`];
                return newErrors;
            });
        }
    };

    const addPost = () => { setPosts([...posts, { postName: '', candidates: [''] }]); };
    const removePost = (index) => {
        if (posts.length <= 1) { toast.error('At least one post required'); return; }
        setPosts(posts.filter((_, i) => i !== index));
    };

    const addCandidate = (postIndex) => {
        const newPosts = [...posts];
        newPosts[postIndex].candidates.push('');
        setPosts(newPosts);
    };

    const removeCandidate = (postIndex, candidateIndex) => {
        if (posts[postIndex].candidates.length <= 1) { toast.error('At least one candidate required'); return; }
        const newPosts = [...posts];
        newPosts[postIndex].candidates = newPosts[postIndex].candidates.filter((_, i) => i !== candidateIndex);
        setPosts(newPosts);
    };

    const validateForm = () => {
        const newErrors = {};
        let isValid = true;

        if (!formData.name.trim()) { newErrors.name = 'Election name is required'; isValid = false; }
        if (!formData.startTime) { newErrors.startTime = 'Start time is required'; isValid = false; }
        if (!formData.endTime) { newErrors.endTime = 'End time is required'; isValid = false; }
        if (!formData.resultTime) { newErrors.resultTime = 'Result time is required'; isValid = false; }
        if (
            formData.startTime &&
            formData.endTime &&
            new Date(formData.startTime) >= new Date(formData.endTime)
        ) {
            newErrors.endTime = 'End time must be after start time';
            isValid = false;
        }

        if (
            formData.endTime &&
            formData.resultTime &&
            new Date(formData.endTime) >= new Date(formData.resultTime)
        ) {
            newErrors.resultTime = 'Result time must be after end time';
            isValid = false;
        }

        posts.forEach((post, pIdx) => {
            if (!post.postName.trim()) { newErrors[`post-${pIdx}`] = 'Post name required'; isValid = false; }
            post.candidates.forEach((cand, cIdx) => {
                if (!cand.trim()) { newErrors[`candidate-${pIdx}-${cIdx}`] = 'Candidate name required'; isValid = false; }
            });
        });
        setErrors(newErrors);
        return isValid;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) { toast.error('Please fix form errors'); return; }
        setLoading(true);
        try {
            await api.post('/election/create', {
            ...formData,
            startTime: istInputToUTC(formData.startTime),
            endTime: istInputToUTC(formData.endTime),
            resultTime: istInputToUTC(formData.resultTime),
            posts: posts.map(p => ({
                postName: p.postName,
                candidates: p.candidates.map(c => ({ name: c.trim() }))
            }))
            });

            setLoading(false);
            setIsSuccess(true);

            confetti({
                particleCount: 150,
                spread: 70,
                origin: { y: 0.6 },
                colors: ['#2563eb', '#9333ea', '#db2777']
            });

            setTimeout(() => {
                setIsSuccess(false);
                onSuccess();
            }, 2500);

        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to create');
            setLoading(false);
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0 },
        exit: { opacity: 0, scale: 0.95 }
    };

    const minDateTime = getISTNowInput();

    if (isSuccess) {
        return (
            <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card"
                style={{
                    padding: '4rem',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '400px',
                    textAlign: 'center'
                }}
            >
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 20, delay: 0.2 }}
                >
                    <CheckCircle size={80} color="#22c55e" strokeWidth={1.5} />
                </motion.div>
                <motion.h2
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    style={{ marginTop: '2rem', fontSize: '2rem', fontWeight: 800 }}
                >
                    Election Successfully Created
                </motion.h2>
                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                    style={{ color: 'var(--text-secondary)', marginTop: '1rem' }}
                >
                    Redirecting to overview...
                </motion.p>
            </motion.div>
        );
    }

    return (
        <motion.div initial="hidden" animate="visible" variants={itemVariants} className="card" style={{ padding: '3rem' }}>
            <div className={styles.formHeader}>
                <h2 style={{ fontSize: '2rem', fontWeight: 900, letterSpacing: '-0.04em' }}>Create New Election</h2>
                <p className={styles.formDescription}>Configure the parameters and candidates for the upcoming ballot.</p>
            </div>

            <form onSubmit={handleSubmit}>
                <section className={styles.section}>
                    <h3 className={styles.sectionTitle}><FileText size={20} /> Election Configuration</h3>
                    <div className={styles.grid}>
                        <div className="form-group">
                            <label className="form-label">BALLOT TITLE</label>
                            <input
                                className={`form-input ${errors.name ? 'error' : ''}`}
                                value={formData.name}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g. Annual Senate Election 2024"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">ORGANIZATION NAME</label>
                            <input
                                className="form-input"
                                value={formData.organization}
                                onChange={e => setFormData({ ...formData, organization: e.target.value })}
                                placeholder="e.g. Government College of Technology, ABC Pvt Ltd"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">RESTRICTED DOMAIN</label>
                            <input
                                className="form-input"
                                value={formData.allowedDomain}
                                onChange={e => setFormData({ ...formData, allowedDomain: e.target.value })}
                                placeholder="institution.com or college.edu"
                            />
                        </div>
                    </div>

                    <div className={styles.grid} style={{ marginTop: '2rem' }}>
                        <div className="form-group">
                            <label className="form-label"><Calendar size={14} style={{ marginRight: '4px' }} /> VOTING COMMENCES</label>
                            <input type="datetime-local" className="form-input" value={formData.startTime} min={minDateTime} onChange={e => setFormData({ ...formData, startTime: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label className="form-label"><Calendar size={14} style={{ marginRight: '4px' }} /> VOTING CONCLUDES</label>
                            <input type="datetime-local" className="form-input" value={formData.endTime} min={formData.startTime || minDateTime} onChange={e => setFormData({ ...formData, endTime: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label className="form-label"><Calendar size={14} style={{ marginRight: '4px' }} /> RESULTS PUBLICATION</label>
                            <input type="datetime-local" className="form-input" value={formData.resultTime} min={formData.endTime || minDateTime} onChange={e => setFormData({ ...formData, resultTime: e.target.value })} />
                        </div>
                    </div>
                </section>

                <section className={styles.section}>
                    <div className={styles.sectionHeader}>
                        <h3 className={styles.sectionTitle}><Users size={20} /> Ballot Structure</h3>
                        <button type="button" onClick={addPost} className="btn btn-outline btn-small">
                            <Plus size={16} /> New Position
                        </button>
                    </div>

                    <div className={styles.postsContainer}>
                        <AnimatePresence mode="popLayout">
                            {posts.map((post, pIdx) => (
                                <motion.div
                                    key={pIdx}
                                    initial="hidden"
                                    animate="visible"
                                    exit="exit"
                                    variants={itemVariants}
                                    className={styles.postCard}
                                >
                                    <div className={styles.postHeader}>
                                        <h4>POSITION #{pIdx + 1}</h4>
                                        {posts.length > 1 && (
                                            <button type="button" onClick={() => removePost(pIdx)} className={styles.removeButton}>
                                                <Trash2 size={18} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">POSITION TITLE</label>
                                        <input
                                            className="form-input"
                                            value={post.postName}
                                            onChange={e => handlePostChange(pIdx, e.target.value)}
                                            placeholder="President, Treasurer, etc."
                                        />
                                    </div>
                                    <div>
                                        <label className="form-label" style={{ marginTop: '1.5rem', display: 'block' }}>CANDIDATE SLATE</label>
                                        <div className={styles.candidatesGrid}>
                                            <AnimatePresence mode="popLayout">
                                                {post.candidates.map((cand, cIdx) => (
                                                    <motion.div key={cIdx} variants={itemVariants} initial="hidden" animate="visible" exit="exit" className={styles.candidateInput}>
                                                        <input
                                                            className="form-input"
                                                            value={cand}
                                                            onChange={e => handleCandidateChange(pIdx, cIdx, e.target.value)}
                                                            placeholder={`Candidate ${cIdx + 1}`}
                                                        />
                                                        {post.candidates.length > 1 && (
                                                            <button type="button" onClick={() => removeCandidate(pIdx, cIdx)} className={styles.removeCandidate}>
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </motion.div>
                                                ))}
                                            </AnimatePresence>
                                            <button type="button" onClick={() => addCandidate(pIdx)} className={styles.addCandidateBtn}>
                                                <Plus size={18} />
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                </section>

                <div className={styles.actions}>
                    <button type="submit" className="btn btn-primary btn-large" style={{ padding: '1rem 4rem' }} disabled={loading}>
                        {loading ? 'Finalizing...' : 'Launch Official Election'} <Save size={18} style={{ marginLeft: '10px' }} />
                    </button>
                </div>
            </form>
        </motion.div>
    );
};


CreateElectionForm.propTypes = { onSuccess: PropTypes.func.isRequired };
export default CreateElectionForm;
