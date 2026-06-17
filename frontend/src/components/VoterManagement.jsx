import { useState, useEffect } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';
import { Search, Plus, Edit, Trash2, RefreshCw, Users } from 'lucide-react';
import styles from '../styles/Election.module.css';

const VoterManagement = () => {
    const [elections, setElections] = useState([]);
    const [selectedElection, setSelectedElection] = useState('');
    const [voters, setVoters] = useState([]);
    const [filteredVoters, setFilteredVoters] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(false);
    const [loadingElections, setLoadingElections] = useState(false);
    const [pollingInterval, setPollingInterval] = useState(null);
    
    // Pagination states
    const [currentPage, setCurrentPage] = useState(1);
    const votersPerPage = 10;
    
    // Form states
    const [showAddForm, setShowAddForm] = useState(false);
    const [editingVoter, setEditingVoter] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        rollNumber: '',
        phone: ''
    });

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (pollingInterval) {
                clearInterval(pollingInterval);
            }
        };
    }, [pollingInterval]);

    // Fetch elections on component mount
    useEffect(() => {
        fetchElections();
    }, []);

    // Filter voters when search term or voters change
    useEffect(() => {
        setCurrentPage(1); // Reset page on filter
        if (!searchTerm) {
            setFilteredVoters(voters);
        } else {
            const filtered = voters.filter(voter => 
                voter.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                voter.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (voter.rollNumber && voter.rollNumber.toLowerCase().includes(searchTerm.toLowerCase()))
            );
            setFilteredVoters(filtered);
        }
    }, [searchTerm, voters]);

    const fetchElections = async () => {
        setLoadingElections(true);
        try {
            const { data } = await api.get('/election/votes');
            setElections(data || []);
        } catch (error) {
            console.error("Failed to fetch elections", error);
            toast.error("Failed to load elections");
        } finally {
            setLoadingElections(false);
        }
    };

    const fetchVoters = async (electionId) => {
        if (!electionId) return;
        
        setLoading(true);
        try {
            const { data } = await api.get(`/voters/${electionId}`);
            setVoters(data.voters || []);
            setFilteredVoters(data.voters || []);
        } catch (error) {
            console.error("Failed to fetch voters", error);
            toast.error("Failed to load voters");
            setVoters([]);
            setFilteredVoters([]);
        } finally {
            setLoading(false);
        }
    };

    // Start polling for voter updates
    const startPolling = (electionId) => {
        // Clear any existing interval
        if (pollingInterval) {
            clearInterval(pollingInterval);
        }
        
        // Start new polling interval (every 10 seconds)
        const interval = setInterval(() => {
            if (electionId && selectedElection === electionId) {
                fetchVoters(electionId);
            }
        }, 10000);
        
        setPollingInterval(interval);
    };

    // Stop polling
    const stopPolling = () => {
        if (pollingInterval) {
            clearInterval(pollingInterval);
            setPollingInterval(null);
        }
    };

    const handleElectionChange = (e) => {
        const electionId = e.target.value;
        setSelectedElection(electionId);
        if (electionId) {
            fetchVoters(electionId);
            startPolling(electionId);
        } else {
            setVoters([]);
            setFilteredVoters([]);
            stopPolling();
        }
    };

    const handleSearchChange = (e) => {
        setSearchTerm(e.target.value);
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    const resetForm = () => {
        setFormData({
            name: '',
            email: '',
            rollNumber: '',
            phone: ''
        });
        setShowAddForm(false);
        setEditingVoter(null);
    };

    const handleAddVoter = async (e) => {
        e.preventDefault();
        if (!selectedElection) {
            toast.error("Please select an election first");
            return;
        }

        try {
            const response = await api.post('/voters', {
                electionId: selectedElection,
                name: formData.name,
                email: formData.email,
                rollNumber: formData.rollNumber,
                phone: formData.phone
            });

            toast.success(response.data.message);
            resetForm();
            fetchVoters(selectedElection); // Refresh the voter list
        } catch (error) {
            const errorMsg = error.response?.data?.message || 'Failed to add voter';
            toast.error(errorMsg);
        }
    };

    const handleUpdateVoter = async (e) => {
        e.preventDefault();
        if (!editingVoter) return;

        try {
            const response = await api.put(`/voters/${editingVoter._id}`, {
                name: formData.name,
                email: formData.email,
                rollNumber: formData.rollNumber,
                phone: formData.phone
            });

            toast.success(response.data.message);
            resetForm();
            fetchVoters(selectedElection); // Refresh the voter list
        } catch (error) {
            const errorMsg = error.response?.data?.message || 'Failed to update voter';
            toast.error(errorMsg);
        }
    };

    const handleDeleteVoter = async (voterId) => {
        if (!window.confirm("Are you sure you want to delete this voter?")) {
            return;
        }

        try {
            const response = await api.delete(`/voters/${voterId}`);
            toast.success(response.data.message);
            fetchVoters(selectedElection); // Refresh the voter list
        } catch (error) {
            const errorMsg = error.response?.data?.message || 'Failed to delete voter';
            toast.error(errorMsg);
        }
    };

    const startEditVoter = (voter) => {
        setEditingVoter(voter);
        setFormData({
            name: voter.name,
            email: voter.email,
            rollNumber: voter.rollNumber || voter.rollNo || '',
            phone: voter.phone || ''
        });
        setShowAddForm(true);
    };

    const startAddVoter = () => {
        resetForm();
        setShowAddForm(true);
    };

    // Helper for Search Term Highlighting
    const highlightMatch = (text, search) => {
        if (!text) return '';
        if (!search) return text;
        const regex = new RegExp(`(${search.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
        const parts = text.split(regex);
        return parts.map((part, index) => 
            regex.test(part) ? <mark key={index} style={{ backgroundColor: '#fef08a', color: '#1e293b', padding: '0 2px', borderRadius: '2px' }}>{part}</mark> : part
        );
    };

    // Pagination calculations
    const indexOfLastVoter = currentPage * votersPerPage;
    const indexOfFirstVoter = indexOfLastVoter - votersPerPage;
    const currentVoters = filteredVoters.slice(indexOfFirstVoter, indexOfLastVoter);
    const totalPages = Math.ceil(filteredVoters.length / votersPerPage);

    return (
        <div className={styles.sectionHeader}>
            <div className="section-header">
                <h2 className={styles.sectionTitle}>Voter Management</h2>
                <p className={styles.sectionSubtitle}>Manage voters for your elections</p>
            </div>

            {/* Election Selection */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Select Election</label>
                {loadingElections ? (
                    <div className="skeleton skeleton-text" style={{ height: '42px', borderRadius: 'var(--radius-md)' }}></div>
                ) : elections.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        No elections found. Please create an election first.
                    </div>
                ) : (
                    <select
                        className="form-input"
                        value={selectedElection}
                        onChange={handleElectionChange}
                        required
                    >
                        <option value="">-- Choose Election --</option>
                        {elections.map(election => (
                            <option key={election._id} value={election._id}>
                                {election.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            {selectedElection && (
                <>
                    {/* Controls */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flex: 1, minWidth: '280px' }}>
                            <div className="form-group" style={{ flex: 1, margin: 0 }}>
                                <div className="input-with-icon">
                                    <Search size={18} />
                                    <input
                                        type="text"
                                        className="form-input"
                                        placeholder="Search voters..."
                                        value={searchTerm}
                                        onChange={handleSearchChange}
                                    />
                                </div>
                            </div>
                            
                            <button 
                                className="btn btn-outline"
                                onClick={() => fetchVoters(selectedElection)}
                                disabled={loading}
                                style={{ height: '44px', width: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                                <RefreshCw size={18} className={loading ? 'spin' : ''} />
                            </button>
                        </div>
                        
                        <button 
                            className="btn btn-primary"
                            onClick={startAddVoter}
                        >
                            <Plus size={18} style={{ marginRight: '0.5rem' }} />
                            Add Voter
                        </button>
                    </div>

                    {/* Add/Edit Form */}
                    {showAddForm && (
                        <div className="card" style={{ marginBottom: '1.5rem', animation: 'fadeIn var(--transition-base)' }}>
                            <h3 style={{ marginBottom: '1rem', fontWeight: 700 }}>{editingVoter ? 'Edit Voter' : 'Add New Voter'}</h3>
                            <form onSubmit={editingVoter ? handleUpdateVoter : handleAddVoter}>
                                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label">Name</label>
                                        <input
                                            type="text"
                                            name="name"
                                            className="form-input"
                                            value={formData.name}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label">Email</label>
                                        <input
                                            type="email"
                                            name="email"
                                            className="form-input"
                                            value={formData.email}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label">Roll Number</label>
                                        <input
                                            type="text"
                                            name="rollNumber"
                                            className="form-input"
                                            value={formData.rollNumber}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>

                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label">Phone Number</label>
                                        <input
                                            type="text"
                                            name="phone"
                                            className="form-input"
                                            value={formData.phone}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                </div>
                                
                                <div className="form-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                                    <button type="button" className="btn btn-outline" onClick={resetForm}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        {editingVoter ? 'Update Voter' : 'Add Voter'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Voters Table */}
                    <div className="card" style={{ padding: '1.5rem 0' }}>
                        {loading ? (
                            <div className="loading-container" style={{ padding: '3rem 0', textAlign: 'center' }}>
                                <div className="spinner-large" style={{ margin: '0 auto 1rem' }}></div>
                                <p style={{ color: 'var(--text-secondary)' }}>Loading voters...</p>
                            </div>
                        ) : filteredVoters.length === 0 ? (
                            <div className="empty-state" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
                                <div className="empty-state-icon" style={{ marginBottom: '1rem', color: 'var(--text-muted)' }}>
                                    <Users size={48} />
                                </div>
                                <h3 style={{ marginBottom: '0.5rem', fontWeight: 700 }}>No Voters Found</h3>
                                <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>{searchTerm ? 'No voters match your search criteria.' : 'No voters have been added to this election yet.'}</p>
                                {!searchTerm && (
                                    <button className="btn btn-primary" onClick={startAddVoter}>
                                        Add Your First Voter
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div style={{ padding: '0 1.5rem', marginBottom: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                    Showing {indexOfFirstVoter + 1}-{Math.min(indexOfLastVoter, filteredVoters.length)} of {filteredVoters.length} voters
                                </div>
                                
                                <div className="table-responsive" style={{ maxHeight: '480px', overflowY: 'auto', position: 'relative' }}>
                                    <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                        <thead style={{ position: 'sticky', top: 0, backgroundColor: 'var(--surface)', zIndex: 10, boxShadow: 'inset 0 -1px 0 var(--border)' }}>
                                            <tr>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Name</th>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Email</th>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Roll Number</th>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Phone</th>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Status</th>
                                                <th style={{ padding: '1rem 1.5rem', textAlign: 'left' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {currentVoters.map(voter => (
                                                <tr key={voter._id} style={{ borderBottom: '1px solid var(--border)', transition: 'background-color 0.2s' }}>
                                                    <td style={{ padding: '1rem 1.5rem' }}>{highlightMatch(voter.name, searchTerm)}</td>
                                                    <td style={{ padding: '1rem 1.5rem' }}>{highlightMatch(voter.email, searchTerm)}</td>
                                                    <td style={{ padding: '1rem 1.5rem' }}>{highlightMatch(voter.rollNumber || voter.rollNo, searchTerm)}</td>
                                                    <td style={{ padding: '1rem 1.5rem' }}>{voter.phone || 'N/A'}</td>
                                                    <td style={{ padding: '1rem 1.5rem' }}>
                                                        {voter.hasVoted ? (
                                                            <span className="status-badge" style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                                                Voted
                                                            </span>
                                                        ) : (
                                                            <span className="status-badge" style={{ backgroundColor: 'rgba(148, 163, 184, 0.1)', color: '#94a3b8', border: '1px solid rgba(148, 163, 184, 0.3)', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                                                Not Voted
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '1rem 1.5rem' }}>
                                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                            <button
                                                                className="btn btn-sm btn-outline"
                                                                onClick={() => startEditVoter(voter)}
                                                                title="Edit"
                                                                style={{ padding: '0.35rem' }}
                                                            >
                                                                <Edit size={16} />
                                                            </button>
                                                            <button
                                                                className="btn btn-sm btn-danger"
                                                                onClick={() => handleDeleteVoter(voter._id)}
                                                                title="Delete"
                                                                style={{ padding: '0.35rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)' }}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Pagination Controls */}
                                {totalPages > 1 && (
                                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1rem', marginTop: '1.5rem', padding: '0 1.5rem' }}>
                                        <button 
                                            className="btn btn-sm btn-outline"
                                            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                            disabled={currentPage === 1}
                                        >
                                            Previous
                                        </button>
                                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                            Page {currentPage} of {totalPages}
                                        </span>
                                        <button 
                                            className="btn btn-sm btn-outline"
                                            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                            disabled={currentPage === totalPages}
                                        >
                                            Next
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default VoterManagement;