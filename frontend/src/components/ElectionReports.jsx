import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { Download, BarChart2, FileText, Clock, Users, CheckCircle, AlertCircle, RefreshCw, FolderOpen } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/Election.module.css';
import { formatISTDateTime, getElectionStatusFromDates } from '../utils/timeUtilsFrontend';

const BACKEND_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:5000');

const ElectionReports = () => {
    const [elections, setElections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchElections = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);
            const { data } = await api.get('/election/votes');
            setElections(data || []);
        } catch (error) {
            console.error("Failed to fetch elections", error);
            toast.error("Failed to load elections");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchElections();
    }, [fetchElections]);

    // Auto-refresh every 30s if any election is RESULT_PUBLISHED but report not yet generated
    useEffect(() => {
        const hasPendingReports = elections.some((e) => {
            const s = getElectionStatusFromDates(e.startTime, e.endTime, e.resultTime);
            return s === 'RESULT_PUBLISHED' && !e.reportGenerated;
        });
        if (!hasPendingReports) return;
        const interval = setInterval(() => fetchElections(true), 30000);
        return () => clearInterval(interval);
    }, [elections, fetchElections]);

    const handleDownloadReport = (election) => {
        if (!election.reportPath) {
            toast.warn('Report is still being generated. Please try again in a few moments.');
            return;
        }
        // reportPath is like "/reports/election_xxx_yyy.pdf" — serve via backend static route
        const url = `${BACKEND_URL}${election.reportPath}`;
        const link = document.createElement('a');
        link.href = url;
        const fileName = election.reportPath.split('/').pop();
        link.setAttribute('download', fileName || `election_report_${election._id}.pdf`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Report download started!');
    };

    const handleFallbackDownload = async (electionId) => {
        // On-demand streaming fallback if auto-generated file is not ready
        try {
            toast.info('Generating report on-demand, please wait...');
            const response = await api.get(`/election/${electionId}/report`, {
                responseType: 'blob'
            });
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `election_report_${electionId}.pdf`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
            toast.success('Report downloaded!');
            // Refresh to pick up any newly saved report path
            fetchElections(true);
        } catch (error) {
            console.error('Failed to generate report', error);
            toast.error('Failed to generate report.');
        }
    };

    const getElectionStatus = (election) => {
        const status = getElectionStatusFromDates(election.startTime, election.endTime, election.resultTime);
        if (status === 'UPCOMING') return { status: 'UPCOMING', label: 'Upcoming', color: 'var(--warning)' };
        if (status === 'ACTIVE') return { status: 'ACTIVE', label: 'Live', color: 'var(--primary)' };
        if (status === 'COMPLETED') return { status: 'COMPLETED', label: 'Completed', color: 'var(--info)' };
        return { status: 'RESULT_PUBLISHED', label: 'Published', color: 'var(--success)' };
    };

    if (loading) {
        return (
            <div className="card">
                <div className="loading-container">
                    <div className="spinner-large"></div>
                    <p>Loading elections...</p>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.sectionHeader}>
            <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h2 className={styles.sectionTitle}>Election Intelligence</h2>
                    <p className={styles.sectionSubtitle}>Certified reports are auto-generated when elections reach &ldquo;Result Published&rdquo; status</p>
                </div>
                <button
                    className="btn btn-sm"
                    onClick={() => fetchElections(true)}
                    disabled={refreshing}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                    <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
                    {refreshing ? 'Refreshing...' : 'Refresh'}
                </button>
            </div>

            {elections.length === 0 ? (
                <div className="card">
                    <div className="empty-state">
                        <div className="empty-state-icon">
                            <BarChart2 size={48} />
                        </div>
                        <h3>No Elections Found</h3>
                        <p>Create an election first to generate reports and analytics.</p>
                    </div>
                </div>
            ) : (
                <>
                    {/* Report cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
                        {elections.map((election) => {
                            const status = getElectionStatus(election);
                            const isPublished = status.status === 'RESULT_PUBLISHED';
                            const hasReport = isPublished && election.reportGenerated && election.reportPath;
                            const pendingReport = isPublished && !election.reportGenerated;

                            return (
                                <div
                                    key={election._id}
                                    className="card"
                                    style={{
                                        borderLeft: `4px solid ${hasReport ? 'var(--success)' : pendingReport ? 'var(--warning)' : status.color}`,
                                        padding: '1.5rem',
                                    }}
                                >
                                    {/* Header */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {election.name}
                                            </h4>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                                                ID: {election._id}
                                            </div>
                                        </div>
                                        <span
                                            className="status-badge"
                                            style={{ backgroundColor: `${status.color}20`, color: status.color, border: `1px solid ${status.color}40`, marginLeft: '0.75rem', flexShrink: 0 }}
                                        >
                                            {status.label}
                                        </span>
                                    </div>

                                    {/* Timeline */}
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.8rem' }}>
                                        <div>
                                            <span style={{ color: 'var(--text-secondary)' }}>Start: </span>
                                            <span>{formatISTDateTime(election.startTime)}</span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-secondary)' }}>End: </span>
                                            <span>{formatISTDateTime(election.endTime)}</span>
                                        </div>
                                        <div style={{ gridColumn: '1 / -1' }}>
                                            <span style={{ color: 'var(--text-secondary)' }}>Results at: </span>
                                            <span>{formatISTDateTime(election.resultTime)}</span>
                                        </div>
                                    </div>

                                    {/* Report Status */}
                                    {isPublished && (
                                        <div style={{
                                            padding: '0.75rem',
                                            borderRadius: 'var(--radius-sm)',
                                            background: hasReport ? 'var(--success)10' : 'var(--warning)10',
                                            border: `1px solid ${hasReport ? 'var(--success)' : 'var(--warning)'}30`,
                                            marginBottom: '1rem'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: hasReport ? '0.5rem' : 0 }}>
                                                {hasReport
                                                    ? <CheckCircle size={16} style={{ color: 'var(--success)', flexShrink: 0 }} />
                                                    : <AlertCircle size={16} style={{ color: 'var(--warning)', flexShrink: 0 }} />
                                                }
                                                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: hasReport ? 'var(--success)' : 'var(--warning)' }}>
                                                    {hasReport ? 'Report Ready' : 'Generating Report...'}
                                                </span>
                                                {pendingReport && (
                                                    <RefreshCw size={12} className="spin" style={{ marginLeft: 'auto', color: 'var(--warning)' }} />
                                                )}
                                            </div>
                                            {hasReport && election.reportPath && (
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.73rem', color: 'var(--text-secondary)', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                                                    <FolderOpen size={12} style={{ flexShrink: 0 }} />
                                                    <span>backend{election.reportPath}</span>
                                                </div>
                                            )}
                                            {pendingReport && (
                                                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                                    Auto-generated 5 minutes after result time. Refreshing automatically.
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Actions */}
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        {hasReport ? (
                                            <button
                                                className="btn btn-sm btn-primary"
                                                onClick={() => handleDownloadReport(election)}
                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                                            >
                                                <Download size={14} />
                                                Download Saved Report
                                            </button>
                                        ) : isPublished ? (
                                            <button
                                                className="btn btn-sm"
                                                onClick={() => handleFallbackDownload(election._id)}
                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                                            >
                                                <Download size={14} />
                                                Generate &amp; Download Now
                                            </button>
                                        ) : (
                                            <button
                                                className="btn btn-sm"
                                                disabled
                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', opacity: 0.5, cursor: 'not-allowed' }}
                                                title="Report available after results are published"
                                            >
                                                <Clock size={14} />
                                                Pending Publication
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Info box */}
                    <div style={{ padding: '1.5rem', background: 'var(--background-light)', borderRadius: 'var(--radius-md)' }}>
                        <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <FileText size={20} />
                            About Election Reports
                        </h4>
                        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                                <div style={{ background: 'var(--primary)20', padding: '0.5rem', borderRadius: 'var(--radius-sm)', minWidth: '2.5rem', textAlign: 'center' }}>
                                    <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
                                </div>
                                <div>
                                    <h5 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>Auto-Generated PDF</h5>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                                        Reports are automatically saved to <code>backend/reports/</code> 5 minutes after result time
                                    </p>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                                <div style={{ background: 'var(--success)20', padding: '0.5rem', borderRadius: 'var(--radius-sm)', minWidth: '2.5rem', textAlign: 'center' }}>
                                    <Users size={18} style={{ color: 'var(--success)' }} />
                                </div>
                                <div>
                                    <h5 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>Voter Statistics</h5>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                                        Turnout percentages, voter participation, and voting patterns
                                    </p>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                                <div style={{ background: 'var(--info)20', padding: '0.5rem', borderRadius: 'var(--radius-sm)', minWidth: '2.5rem', textAlign: 'center' }}>
                                    <FolderOpen size={18} style={{ color: 'var(--info)' }} />
                                </div>
                                <div>
                                    <h5 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>File Location Tracking</h5>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                                        Each report&apos;s exact server file path is stored and displayed for audit purposes
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ElectionReports;