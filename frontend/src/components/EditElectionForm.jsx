import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import api from '../services/api';
import { Clock, Calendar, Save, X, AlertCircle } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/CreateElectionForm.module.css';

const EditElectionForm = ({ electionId, initialData, onClose, onSave }) => {
    const [formData, setFormData] = useState({
        name: '',
        startTime: '',
        endTime: '',
        resultTime: ''
    });
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (initialData) {
            setFormData({
                name: initialData.name || '',
                startTime: initialData.startTime ? new Date(initialData.startTime).toISOString().slice(0, 16) : '',
                endTime: initialData.endTime ? new Date(initialData.endTime).toISOString().slice(0, 16) : '',
                resultTime: initialData.resultTime ? new Date(initialData.resultTime).toISOString().slice(0, 16) : ''
            });
        }
    }, [initialData]);

    const validateForm = () => {
        const newErrors = {};

        if (!formData.name.trim()) {
            newErrors.name = 'Election name is required';
        }

        if (!formData.startTime) {
            newErrors.startTime = 'Start time is required';
        }

        if (!formData.endTime) {
            newErrors.endTime = 'End time is required';
        }

        if (!formData.resultTime) {
            newErrors.resultTime = 'Result time is required';
        }

        if (formData.startTime && formData.endTime) {
            const start = new Date(formData.startTime);
            const end = new Date(formData.endTime);
            if (start >= end) {
                newErrors.startTime = 'Start time must be before end time';
                newErrors.endTime = 'End time must be after start time';
            }
        }

        if (formData.endTime && formData.resultTime) {
            const end = new Date(formData.endTime);
            const result = new Date(formData.resultTime);
            if (end >= result) {
                newErrors.endTime = 'End time must be before result time';
                newErrors.resultTime = 'Result time must be after end time';
            }
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateForm()) {
            return;
        }

        setLoading(true);
        try {
            const response = await api.put(`/election/${electionId}`, {
                name: formData.name,
                startTime: formData.startTime,
                endTime: formData.endTime,
                resultTime: formData.resultTime
            });

            toast.success('Election updated successfully!');
            if (onSave) {
                onSave(response.data.election);
            }
        } catch (error) {
            console.error('Update election error:', error);
            const errorMessage = error.response?.data?.message || 'Failed to update election';
            toast.error(errorMessage);
            setErrors({ submit: errorMessage });
        } finally {
            setLoading(false);
        }
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));

        // Clear error when user starts typing
        if (errors[name]) {
            setErrors(prev => ({
                ...prev,
                [name]: ''
            }));
        }
    };

    const now = new Date();
    const minDateTime = now.toISOString().slice(0, 16);

    return (
        <div className={styles.overlay}>
            <div className={styles.formContainer}>
                <div className={styles.formHeader}>
                    <h2>Edit Election</h2>
                    <button 
                        type="button" 
                        className={styles.closeButton}
                        onClick={onClose}
                        disabled={loading}
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <label htmlFor="name">Election Name</label>
                        <input
                            type="text"
                            id="name"
                            name="name"
                            value={formData.name}
                            onChange={handleInputChange}
                            disabled={loading}
                            className={errors.name ? styles.inputError : ''}
                        />
                        {errors.name && (
                            <div className={styles.errorMessage}>
                                <AlertCircle size={14} />
                                {errors.name}
                            </div>
                        )}
                    </div>

                    <div className={styles.inputGroup}>
                        <label htmlFor="startTime">
                            <Calendar size={16} />
                            Start Time
                        </label>
                        <input
                            type="datetime-local"
                            id="startTime"
                            name="startTime"
                            value={formData.startTime}
                            onChange={handleInputChange}
                            disabled={loading}
                            min={minDateTime}
                            className={errors.startTime ? styles.inputError : ''}
                        />
                        {errors.startTime && (
                            <div className={styles.errorMessage}>
                                <AlertCircle size={14} />
                                {errors.startTime}
                            </div>
                        )}
                    </div>

                    <div className={styles.inputGroup}>
                        <label htmlFor="endTime">
                            <Clock size={16} />
                            End Time
                        </label>
                        <input
                            type="datetime-local"
                            id="endTime"
                            name="endTime"
                            value={formData.endTime}
                            onChange={handleInputChange}
                            disabled={loading}
                            min={formData.startTime || minDateTime}
                            className={errors.endTime ? styles.inputError : ''}
                        />
                        {errors.endTime && (
                            <div className={styles.errorMessage}>
                                <AlertCircle size={14} />
                                {errors.endTime}
                            </div>
                        )}
                    </div>

                    <div className={styles.inputGroup}>
                        <label htmlFor="resultTime">
                            <Clock size={16} />
                            Result Publication Time
                        </label>
                        <input
                            type="datetime-local"
                            id="resultTime"
                            name="resultTime"
                            value={formData.resultTime}
                            onChange={handleInputChange}
                            disabled={loading}
                            min={formData.endTime || minDateTime}
                            className={errors.resultTime ? styles.inputError : ''}
                        />
                        {errors.resultTime && (
                            <div className={styles.errorMessage}>
                                <AlertCircle size={14} />
                                {errors.resultTime}
                            </div>
                        )}
                    </div>

                    {errors.submit && (
                        <div className={styles.errorMessage}>
                            <AlertCircle size={14} />
                            {errors.submit}
                        </div>
                    )}

                    <div className={styles.formActions}>
                        <button
                            type="button"
                            className="btn btn-outline"
                            onClick={onClose}
                            disabled={loading}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <div className="loader-small"></div>
                                    Updating...
                                </>
                            ) : (
                                <>
                                    <Save size={16} />
                                    Update Election
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

EditElectionForm.propTypes = {
    electionId: PropTypes.string.isRequired,
    initialData: PropTypes.shape({
        name: PropTypes.string,
        startTime: PropTypes.string,
        endTime: PropTypes.string,
        resultTime: PropTypes.string
    }),
    onClose: PropTypes.func.isRequired,
    onSave: PropTypes.func
};

export default EditElectionForm;