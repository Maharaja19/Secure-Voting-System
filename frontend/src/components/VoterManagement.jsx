import { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';
import { Search, Plus, Edit, Trash2, RefreshCw } from 'lucide-react';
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
    
    // Form states
    const [showAddForm, setShowAddForm] = useState(false);
    const [editingVoter, setEditingVoter] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        rollNumber: ''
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
        if (!searchTerm) {
            setFilteredVoters(voters);
        } else {
            const filtered = voters.filter(voter => 
                voter.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                voter.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                voter.rollNumber.toLowerCase().includes(searchTerm.toLowerCase())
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
            rollNumber: ''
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
                rollNumber: formData.rollNumber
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
                rollNumber: formData.rollNumber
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
            rollNumber: voter.rollNumber
        });
        setShowAddForm(true);
    };

    const startAddVoter = () => {
        resetForm();
        setShowAddForm(true);
    };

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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <div className="form-group" style={{ flex: 1, minWidth: '300px' }}>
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
                        <div className="card" style={{ marginBottom: '1rem' }}>
                            <h3>{editingVoter ? 'Edit Voter' : 'Add New Voter'}</h3>
                            <form onSubmit={editingVoter ? handleUpdateVoter : handleAddVoter}>
                                <div className="form-row">
                                    <div className="form-group">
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
                                    
                                    <div className="form-group">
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
                                    
                                    <div className="form-group">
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
                                </div>
                                
                                <div className="form-actions">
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
                    <div className="card">
                        {loading ? (
                            <div className="loading-container">
                                <div className="spinner-large"></div>
                                <p>Loading voters...</p>
                            </div>
                        ) : filteredVoters.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <Users size={48} />
                                </div>
                                <h3>No Voters Found</h3>
                                <p>{searchTerm ? 'No voters match your search criteria.' : 'No voters have been added to this election yet.'}</p>
                                {!searchTerm && (
                                    <button className="btn btn-primary" onClick={startAddVoter}>
                                        Add Your First Voter
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
                                    Showing {filteredVoters.length} of {voters.length} voters
                                </div>
                                
                                <div className="table-responsive">
                                    <table className="table">
                                        <thead>
                                            <tr>
                                                <th>Name</th>
                                                <th>Email</th>
                                                <th>Roll Number</th>
                                                <th>Status</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredVoters.map(voter => (
                                                <tr key={voter._id}>
                                                    <td>{voter.name}</td>
                                                    <td>{voter.email}</td>
                                                    <td>{voter.rollNumber}</td>
                                                    <td>
                                                        <span className={`status-badge ${voter.hasVoted ? 'completed' : 'upcoming'}`}>
                                                            {voter.hasVoted ? 'Voted' : 'Not Voted'}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                            <button
                                                                className="btn btn-sm btn-outline"
                                                                onClick={() => startEditVoter(voter)}
                                                                title="Edit"
                                                            >
                                                                <Edit size={16} />
                                                            </button>
                                                            <button
                                                                className="btn btn-sm btn-danger"
                                                                onClick={() => handleDeleteVoter(voter._id)}
                                                                title="Delete"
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
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default VoterManagement;