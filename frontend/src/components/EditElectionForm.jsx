import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import api from '../services/api';
import { Clock, Calendar, Save, X, AlertCircle } from 'lucide-react';
import { toast } from 'react-toastify';
import styles from '../styles/CreateElectionForm.module.css';

import {
    utcToISTInput,
    istInputToUTC,
    getISTNowInput
} from '../utils/timeUtilsFrontend';

const EditElectionForm = ({ electionId, initialData, onClose, onSave }) => {
    const [formData, setFormData] = useState({
        name: '',
        organization: '',
        startTime: '',
        endTime: '',
        resultTime: ''
    });

    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});

    /**
     * Load initial election data (UTC → IST)
     */
    useEffect(() => {
        if (!initialData) return;

        const getOrgStr = (data) => {
            if (!data) return '';
            if (typeof data.organization === 'string') return data.organization;
            if (data.organization && typeof data.organization === 'object') return data.organization.name || '';
            if (data.organizationName) return data.organizationName;
            return '';
        };

        setFormData({
            name: initialData.name || '',
            organization: getOrgStr(initialData),
            startTime: utcToISTInput(initialData.startTime),
            endTime: utcToISTInput(initialData.endTime),
            resultTime: utcToISTInput(initialData.resultTime)
        });
    }, [initialData]);

    /**
     * Validate form
     */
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
            if (new Date(formData.startTime) >= new Date(formData.endTime)) {
                newErrors.startTime = 'Start time must be before end time';
                newErrors.endTime = 'End time must be after start time';
            }
        }

        if (formData.endTime && formData.resultTime) {
            if (new Date(formData.endTime) >= new Date(formData.resultTime)) {
                newErrors.endTime = 'End time must be before result time';
                newErrors.resultTime = 'Result time must be after end time';
            }
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    /**
     * Submit update (IST → UTC)
     */
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        setLoading(true);
        try {
            const payload = {
                name: formData.name,
                startTime: istInputToUTC(formData.startTime),
                endTime: istInputToUTC(formData.endTime),
                resultTime: istInputToUTC(formData.resultTime)
            };

            const res = await api.put(`/election/${electionId}`, payload);

            toast.success('Election updated successfully');
            onSave?.(res.data.election);
            onClose();
        } catch (err) {
            const msg =
                err.response?.data?.message ||
                'Failed to update election';
            toast.error(msg);
            setErrors({ submit: msg });
        } finally {
            setLoading(false);
        }
    };

    /**
     * Handle input changes
     */
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));

        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: '' }));
        }
    };

    const minDateTime = getISTNowInput();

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
                    {/* Name */}
                    <div className={styles.inputGroup}>
                        <label>Election Name</label>
                        <input
                            name="name"
                            value={formData.name}
                            onChange={handleInputChange}
                            disabled={loading}
                            className={errors.name ? styles.inputError : ''}
                        />
                        {errors.name && (
                            <div className={styles.errorMessage}>
                                <AlertCircle size={14} /> {errors.name}
                            </div>
                        )}
                    </div>

                    {/* Organization */}
                    <div className={styles.inputGroup}>
                        <label>Organization Name</label>
                        <input
                            name="organization"
                            value={formData.organization}
                            onChange={handleInputChange}
                            disabled={loading}
                            placeholder="e.g. Government College of Technology, ABC Pvt Ltd"
                        />
                    </div>

                    {/* Start */}
                    <div className={styles.inputGroup}>
                        <label><Calendar size={16} /> Start Time (IST)</label>
                        <input
                            type="datetime-local"
                            name="startTime"
                            value={formData.startTime}
                            min={minDateTime}
                            onChange={handleInputChange}
                            disabled={loading}
                        />
                        {errors.startTime && <span className={styles.errorMessage}>{errors.startTime}</span>}
                    </div>

                    {/* End */}
                    <div className={styles.inputGroup}>
                        <label><Clock size={16} /> End Time (IST)</label>
                        <input
                            type="datetime-local"
                            name="endTime"
                            value={formData.endTime}
                            min={formData.startTime || minDateTime}
                            onChange={handleInputChange}
                            disabled={loading}
                        />
                        {errors.endTime && <span className={styles.errorMessage}>{errors.endTime}</span>}
                    </div>

                    {/* Result */}
                    <div className={styles.inputGroup}>
                        <label><Clock size={16} /> Result Time (IST)</label>
                        <input
                            type="datetime-local"
                            name="resultTime"
                            value={formData.resultTime}
                            min={formData.endTime || minDateTime}
                            onChange={handleInputChange}
                            disabled={loading}
                        />
                        {errors.resultTime && <span className={styles.errorMessage}>{errors.resultTime}</span>}
                    </div>

                    {errors.submit && (
                        <div className={styles.errorMessage}>
                            <AlertCircle size={14} /> {errors.submit}
                        </div>
                    )}

                    <div className={styles.formActions}>
                        <button type="button" onClick={onClose} disabled={loading}>
                            Cancel
                        </button>
                        <button type="submit" disabled={loading}>
                            <Save size={16} /> Update Election
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

EditElectionForm.propTypes = {
    electionId: PropTypes.string.isRequired,
    initialData: PropTypes.object,
    onClose: PropTypes.func.isRequired,
    onSave: PropTypes.func
};

export default EditElectionForm;