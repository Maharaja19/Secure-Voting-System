import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import { Calendar, Clock, Globe, Eye, BarChart2 } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/Election.module.css';

const ElectionDetailsPage = () => {
    const { electionId } = useParams();
    const { role } = useAuth();
    const navigate = useNavigate();
    const [election, setElection] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchElection = async () => {
            try {
                const response = await api.get(`/election/${electionId}`);
                setElection(response.data);
            } catch (err) {
                setError('Failed to load election details');
                toast.error('Failed to load election details');
            } finally {
                setLoading(false);
            }
        };

        fetchElection();
    }, [electionId]);

    const handleViewResults = () => {
        navigate(`/election/${electionId}/results`);
    };

    const formatDate = (dateString) => {
        return new Date(dateString).toLocaleString();
    };

    if (loading) {
        return (
            <div className="loading-container">
                <div className="spinner-large"></div>
                <p style={{ marginTop: '1rem' }}>Loading election details...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div>
                <Navbar role={role} />
                <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '2rem' }}>
                    <div className="card empty-state">
                        <div className="empty-state-icon">
                            <Eye size={48} />
                        </div>
                        <h3>Error Loading Election</h3>
                        <p>{error}</p>
                        <button
                            className="btn btn-primary"
                            onClick={() => navigate(-1)}
                            style={{ marginTop: '1rem' }}
                        >
                            Go Back
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!election) {
        return (
            <div>
                <Navbar role={role} />
                <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '2rem' }}>
                    <div className="card empty-state">
                        <div className="empty-state-icon">
                            <Eye size={48} />
                        </div>
                        <h3>Election Not Found</h3>
                        <p>The requested election could not be found.</p>
                        <button
                            className="btn btn-primary"
                            onClick={() => navigate(-1)}
                            style={{ marginTop: '1rem' }}
                        >
                            Go Back
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div>
            <Navbar role={role} />
            <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '2rem 1rem 4rem' }}>
                <div style={{ marginBottom: '2rem' }}>
                    <button
                        className="btn btn-outline"
                        onClick={() => navigate(-1)}
                        style={{ marginBottom: '1rem' }}
                    >
                        ← Back to Elections
                    </button>
                    <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{election.name}</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>Detailed information about this election</p>
                </div>

                <div className="card">
                    <div style={{ marginBottom: '2rem' }}>
                        <h2 style={{ marginBottom: '1.5rem', fontSize: '1.5rem' }}>Election Details</h2>

                        <div className={styles.details} style={{ background: 'transparent', padding: 0 }}>
                            <div className={styles.detailItem}>
                                <Calendar size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                <div>
                                    <div className={styles.detailLabel}>Start Time</div>
                                    <div className={styles.detailValue}>{formatDate(election.startTime)}</div>
                                </div>
                            </div>

                            <div className={styles.detailItem}>
                                <Clock size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                <div>
                                    <div className={styles.detailLabel}>End Time</div>
                                    <div className={styles.detailValue}>{formatDate(election.endTime)}</div>
                                </div>
                            </div>

                            <div className={styles.detailItem}>
                                <BarChart2 size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                <div>
                                    <div className={styles.detailLabel}>Results Time</div>
                                    <div className={styles.detailValue}>{formatDate(election.resultTime)}</div>
                                </div>
                            </div>

                            <div className={styles.detailItem}>
                                <Globe size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                <div>
                                    <div className={styles.detailLabel}>Allowed Domain</div>
                                    <div className={styles.detailValue}>{election.allowedDomain}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div style={{ marginBottom: '2rem' }}>
                        <h3 style={{ marginBottom: '1rem', fontSize: '1.25rem' }}>Posts & Candidates</h3>
                        {election.posts?.map((post, index) => (
                            <div key={index} className="card" style={{ marginBottom: '1.5rem', background: 'var(--background)' }}>
                                <h4 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>{post.postName}</h4>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                                    {post.candidates?.map((candidate, cIndex) => (
                                        <div
                                            key={cIndex}
                                            style={{
                                                padding: '0.5rem 1rem',
                                                background: 'var(--surface)',
                                                borderRadius: 'var(--radius-sm)',
                                                border: '1px solid var(--border)',
                                                fontWeight: '500'
                                            }}
                                        >
                                            {candidate.name}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                        <button
                            className="btn btn-primary"
                            onClick={handleViewResults}
                        >
                            View Results
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ElectionDetailsPage;