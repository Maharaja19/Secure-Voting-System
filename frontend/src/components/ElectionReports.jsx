import { useState, useEffect } from 'react';
import api from '../services/api';
import { Download, BarChart2, FileText, Clock, Users } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/Election.module.css';

const ElectionReports = () => {
    const [elections, setElections] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchElections();
    }, []);

    const fetchElections = async () => {
        try {
            setLoading(true);
            const { data } = await api.get('/election/votes');
            setElections(data || []);
        } catch (error) {
            console.error("Failed to fetch elections", error);
            toast.error("Failed to load elections");
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadReport = async (electionId) => {
        try {
            // Make an API call to get the report
            const response = await api.get(`/election/${electionId}/report`, {
                responseType: 'blob' // Important: specify blob response type for PDF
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
            console.error("Failed to download report", error);
            toast.error("Failed to download report");
        }
    };

    const getElectionStatus = (election) => {
        const now = new Date();
        const startTime = new Date(election.startTime);
        const endTime = new Date(election.endTime);
        const resultTime = new Date(election.resultTime);

        if (now < startTime) return { status: 'UPCOMING', label: 'Upcoming', color: 'var(--warning)' };
        if (now >= startTime && now <= endTime) return { status: 'LIVE', label: 'Live', color: 'var(--primary)' };
        if (now > endTime && now < resultTime) return { status: 'COMPLETED', label: 'Completed', color: 'var(--info)' };
        return { status: 'PUBLISHED', label: 'Published', color: 'var(--success)' };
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
            <div className="section-header">
                <h2 className={styles.sectionTitle}>Election Intelligence</h2>
                <p className={styles.sectionSubtitle}>Download certified reports and analytics for your elections</p>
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
                <div className="card">
                    <div className="table-responsive">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Election</th>
                                    <th>Status</th>
                                    <th>Start Time</th>
                                    <th>End Time</th>
                                    <th>Result Time</th>
                                    <th>Posts</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {elections.map((election) => {
                                    const status = getElectionStatus(election);
                                    return (
                                        <tr key={election._id}>
                                            <td>
                                                <div style={{ fontWeight: '600' }}>{election.name}</div>
                                                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                                    {election._id}
                                                </div>
                                            </td>
                                            <td>
                                                <span 
                                                    className="status-badge" 
                                                    style={{ backgroundColor: `${status.color}20`, color: status.color, border: `1px solid ${status.color}40` }}
                                                >
                                                    {status.label}
                                                </span>
                                            </td>
                                            <td>{new Date(election.startTime).toLocaleString()}</td>
                                            <td>{new Date(election.endTime).toLocaleString()}</td>
                                            <td>{new Date(election.resultTime).toLocaleString()}</td>
                                            <td>{election.posts?.length || 0}</td>
                                            <td>
                                                <button
                                                    className="btn btn-sm btn-primary"
                                                    onClick={() => handleDownloadReport(election._id)}
                                                    disabled={status.status !== 'PUBLISHED'}
                                                    title={status.status === 'PUBLISHED' ? 'Download Report' : 'Report available after results are published'}
                                                >
                                                    <Download size={16} style={{ marginRight: '0.5rem' }} />
                                                    {status.status === 'PUBLISHED' ? 'Download' : 'Pending'}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'var(--background-light)', borderRadius: 'var(--radius-md)' }}>
                        <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <FileText size={20} />
                            About Election Reports
                        </h4>
                        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                                <div style={{ 
                                    background: 'var(--primary)20', 
                                    padding: '0.5rem', 
                                    borderRadius: 'var(--radius-sm)',
                                    minWidth: '2.5rem',
                                    textAlign: 'center'
                                }}>
                                    <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
                                </div>
                                <div>
                                    <h5 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>Comprehensive Results</h5>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                                        Detailed vote counts, winner declarations, and candidate rankings
                                    </p>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                                <div style={{ 
                                    background: 'var(--success)20', 
                                    padding: '0.5rem', 
                                    borderRadius: 'var(--radius-sm)',
                                    minWidth: '2.5rem',
                                    textAlign: 'center'
                                }}>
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
                                <div style={{ 
                                    background: 'var(--info)20', 
                                    padding: '0.5rem', 
                                    borderRadius: 'var(--radius-sm)',
                                    minWidth: '2.5rem',
                                    textAlign: 'center'
                                }}>
                                    <Clock size={18} style={{ color: 'var(--info)' }} />
                                </div>
                                <div>
                                    <h5 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>Timeline Analysis</h5>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                                        Election schedule, voting periods, and result publication times
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ElectionReports;