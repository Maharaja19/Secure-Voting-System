import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import { Calendar, Clock, Globe, Eye, BarChart2, Edit3, RefreshCw } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/Election.module.css';
import CountdownTimer from '../components/CountdownTimer';
import EditElectionForm from '../components/EditElectionForm';
import RealTimeClock from '../components/RealTimeClock';
import useElectionStatus from '../hooks/useElectionStatus';
import { formatISTDateTime } from '../utils/timeUtilsFrontend';
import ElectionTimeline from '../components/ElectionTimeline';

const ElectionDetailsPage = () => {
    const { electionId } = useParams();
    const { role } = useAuth();
    const navigate = useNavigate();
    const [election, setElection] = useState(null);
    const [liveStats, setLiveStats] = useState(null);
    const [liveStatsLastUpdated, setLiveStatsLastUpdated] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [editingElection, setEditingElection] = useState(null);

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

    // Phase 4: live stats — 15s polling with last-updated timestamp
    const fetchLiveStats = useCallback(async () => {
        try {
            const response = await api.get(`/election/${electionId}/live-stats`);
            setLiveStats(response.data);
            setLiveStatsLastUpdated(new Date());
        } catch (err) {
            console.error('Failed to fetch live stats:', err);
        }
    }, [electionId]);

    useEffect(() => {
        fetchLiveStats();
        const pollingInterval = setInterval(fetchLiveStats, 15000); // Phase 4: 15s
        return () => clearInterval(pollingInterval);
    }, [fetchLiveStats]);

    // Phase 3: Real-time status from hook (1-second client-side)
    const { status: electionStatus, isTransitioning } = useElectionStatus(
        election?.startTime,
        election?.endTime,
        election?.resultTime,
        {
            enabled: !!election,
            onStatusChange: () => {
                // Refetch live stats immediately on transition
                fetchLiveStats();
            },
        }
    );

    const canEditElection = (electionData) => {
        if (!electionData) return false;
        return electionStatus === 'UPCOMING';
    };

    const handleEditElection = () => {
        setEditingElection(election);
    };

    const handleCloseEdit = () => {
        setEditingElection(null);
    };

    const handleSaveElection = (updatedElection) => {
        setElection(updatedElection);
        setEditingElection(null);
    };

    const handleViewResults = () => {
        navigate(`/election/${electionId}/results`);
    };

    const formatDate = (dateString) => formatISTDateTime(dateString);

    // getElectionStatus now uses the real-time hook value
    const getElectionStatus = () => electionStatus || 'UNKNOWN';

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
            {editingElection && (
                <EditElectionForm
                    electionId={electionId}
                    initialData={election}
                    onClose={handleCloseEdit}
                    onSave={handleSaveElection}
                />
            )}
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
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>🏢</span> Organization: {typeof election.organization === 'string' ? election.organization : (election.organization?.name || election.organizationName || 'Secure Voting Platform')}
                    </div>
                    <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{election.name}</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>Detailed information about this election</p>
                    <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <RealTimeClock variant="full" showSeconds={true} />
                        {isTransitioning && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <RefreshCw size={12} className="spin" /> Status updating…
                            </span>
                        )}
                    </div>
                </div>

                <ElectionTimeline
                    role={role}
                    currentStatus={electionStatus}
                    startTime={election.startTime}
                    endTime={election.endTime}
                    resultTime={election.resultTime}
                />

                <div className="card">
                    <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h2 style={{ marginBottom: '1.5rem', fontSize: '1.5rem' }}>Election Details</h2>
                        {role === 'commissioner' && canEditElection(election) && (
                            <button
                                className="btn btn-secondary"
                                onClick={handleEditElection}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}
                            >
                                <Edit3 size={16} />
                                Edit Election
                            </button>
                        )}
                    </div>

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

                        {/* Status and Countdown Timers (Phase 3: real-time via hook) */}
                        <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'var(--background)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                            <h3 style={{ marginBottom: '1rem', fontSize: '1.25rem' }}>Election Status</h3>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', background: electionStatus === 'UPCOMING' ? 'var(--primary-light)' : electionStatus === 'ACTIVE' ? 'var(--success-bg)' : electionStatus === 'COMPLETED' ? 'var(--warning-light)' : 'var(--success-bg)', color: electionStatus === 'UPCOMING' ? 'var(--primary)' : electionStatus === 'ACTIVE' ? 'var(--success)' : electionStatus === 'COMPLETED' ? 'var(--warning)' : 'var(--success)', fontWeight: '600' }}>
                                    {electionStatus}
                                </div>
                                {electionStatus === 'UPCOMING' && (
                                    <CountdownTimer targetDate={election.startTime} phase="before" />
                                )}
                                {electionStatus === 'ACTIVE' && (
                                    <CountdownTimer targetDate={election.endTime} phase="during" />
                                )}
                                {electionStatus === 'COMPLETED' && (
                                    <CountdownTimer targetDate={election.resultTime} label="Until Results" phase="before" />
                                )}
                                {electionStatus === 'RESULT_PUBLISHED' && (
                                    <CountdownTimer phase="after" />
                                )}
                            </div>
                        </div>

                        {/* Live Vote Statistics (Phase 4: 15s polling) */}
                        <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'var(--background)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', position: 'relative' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                                <h3 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                                    <BarChart2 size={20} style={{ color: 'var(--primary)' }} />
                                    Live Vote Statistics
                                </h3>
                                {liveStatsLastUpdated && (
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <RefreshCw size={10} />
                                        {formatISTDateTime(liveStatsLastUpdated, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, year: undefined, month: undefined, day: undefined })}
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                                <div style={{ padding: '1rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
                                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--primary-gradient)', opacity: 0.3 }}></div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--primary)', marginBottom: '0.25rem' }}>
                                        {liveStats ? liveStats.votesCast : '--'}
                                    </div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Votes Cast</div>
                                </div>
                                <div style={{ padding: '1rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
                                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--text-main)', opacity: 0.3 }}></div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                                        {liveStats ? liveStats.totalVoters : '--'}
                                    </div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Total Voters</div>
                                </div>
                                <div style={{ padding: '1rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
                                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--success-gradient)', opacity: 0.3 }}></div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--success)', marginBottom: '0.25rem' }}>
                                        {liveStats ? `${liveStats.turnoutPercentage}%` : '--%'}
                                    </div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Turnout</div>
                                </div>
                                <div style={{ padding: '1rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
                                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--warning-gradient)', opacity: 0.3 }}></div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--warning)', marginBottom: '0.25rem' }}>
                                        {liveStats ? liveStats.remainingVoters : '--'}
                                    </div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Remaining Voters</div>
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

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
                        {role === 'commissioner' && electionStatus === 'RESULT_PUBLISHED' && (
                            <button
                                className="btn btn-secondary"
                                onClick={async () => {
                                    try {
                                        // Download the PDF report using the API service to include session cookies
                                        const response = await api.get(`/election/${electionId}/report`, {
                                            responseType: 'blob'
                                        });
                                        
                                        // Create a blob from the response data
                                        const blob = new Blob([response.data], { type: 'application/pdf' });
                                        
                                        // Create a download link
                                        const url = window.URL.createObjectURL(blob);
                                        const link = document.createElement('a');
                                        link.href = url;
                                        
                                        // Extract filename from content-disposition header or use default name
                                        const contentDisposition = response.headers['content-disposition'];
                                        let filename = `election_report_${electionId}.pdf`;
                                        if (contentDisposition) {
                                            const filenameMatch = contentDisposition.match(/filename="(.+)"/);
                                            if (filenameMatch && filenameMatch.length > 1) {
                                                filename = filenameMatch[1];
                                            }
                                        }
                                        
                                        link.setAttribute('download', filename);
                                        document.body.appendChild(link);
                                        link.click();
                                        document.body.removeChild(link);
                                        
                                        // Clean up the URL object
                                        window.URL.revokeObjectURL(url);
                                    } catch (error) {
                                        console.error('Failed to download report:', error);
                                        toast.error('Failed to download report');
                                    }
                                }}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                <BarChart2 size={16} />
                                Download Report
                            </button>
                        )}
                        <button
                            className="btn btn-primary"
                            onClick={handleViewResults}
                            disabled={electionStatus !== 'RESULT_PUBLISHED'}
                        >
                            View Results
                        </button>
                    </div>
                </div>
        </div>
    );
};

export default ElectionDetailsPage;