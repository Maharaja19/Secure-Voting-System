import { useState, useEffect } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';
import { FileSpreadsheet, UploadCloud, FileText, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/Upload.module.css';

const UploadExcelForm = () => {
    const [elections, setElections] = useState([]);
    const [selectedElection, setSelectedElection] = useState('');
    const [file, setFile] = useState(null);
    const [notifyMethod, setNotifyMethod] = useState('email');
    const [uploading, setUploading] = useState(false);
    const [loadingElections, setLoadingElections] = useState(true);

    useEffect(() => {
        const fetchElections = async () => {
            try {
                setLoadingElections(true);
                const { data } = await api.get('/election/votes');
                setElections(data || []);
            } catch (error) {
                toast.error('Failed to load elections');
            } finally {
                setLoadingElections(false);
            }
        };
        fetchElections();
    }, []);

    const handleFileChange = (e) => {
        if (e.target.files[0]) setFile(e.target.files[0]);
    };

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!selectedElection || !file) { toast.error("Select election and file"); return; }
        const formData = new FormData();
        formData.append('electionId', selectedElection);
        formData.append('notifyMethod', notifyMethod);
        formData.append('file', file);
        setUploading(true);
        try {
            const { data } = await api.post('/faculty/upload', formData);
            toast.success(`${data.studentsAdded} students added.`);
            setFile(null);
            document.getElementById('file-upload').value = null;
        } catch (error) {
            toast.error(error.response?.data?.message || 'Upload failed');
        } finally { setUploading(false); }
    };

    return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={styles.uploadCard}>
            <div className={styles.header}>
                <div className={styles.iconWrapper}>
                    <FileSpreadsheet size={36} />
                </div>
                <h2 className={styles.title}>Voter Registration</h2>
                <p className={styles.subtitle}>Import bulk student data via Excel spreadsheet.</p>
            </div>

            <form onSubmit={handleUpload}>
                <div className="form-group">
                    <label className="form-label">TARGET ELECTION</label>
                    {loadingElections ? (
                        <div className="skeleton" style={{ height: '52px', borderRadius: 'var(--radius-lg)' }}></div>
                    ) : (
                        <select className="form-input" value={selectedElection} onChange={e => setSelectedElection(e.target.value)} required>
                            <option value="">-- Choose Election --</option>
                            {elections.map(e => <option key={e._id} value={e._id}>{e.name}</option>)}
                        </select>
                    )}
                </div>

                <div className="form-group">
                    <label className="form-label">NOTIFICATION CHANNEL</label>
                    <select className="form-input" value={notifyMethod} onChange={e => setNotifyMethod(e.target.value)}>
                        <option value="email">Institutional Email</option>
                        <option value="sms">Mobile SMS</option>
                        <option value="both">Multi-Channel (Email & SMS)</option>
                    </select>
                </div>

                <div className="form-group">
                    <label className="form-label">DOCUMENT UPLOAD (.XLSX)</label>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>
                        <strong style={{ color: 'var(--error-text)' }}>⚠ ALL FIELDS REQUIRED:</strong> Name | Email | RollNo | Phone | Image
                    </label>
                    <div className={styles.dropzone} onClick={() => !uploading && document.getElementById('file-upload').click()}>
                        <input id="file-upload" type="file" accept=".xlsx, .xls" onChange={handleFileChange} style={{ display: 'none' }} disabled={uploading} />
                        <AnimatePresence mode="wait">
                            {file ? (
                                <motion.div key="file" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} style={{ textAlign: 'center' }}>
                                    <FileText size={48} className={styles.uploadIcon} />
                                    <p className={styles.fileName}>{file.name}</p>
                                    <p className={styles.fileHint}>Click to switch document</p>
                                </motion.div>
                            ) : (
                                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ textAlign: 'center' }}>
                                    <UploadCloud size={48} className={styles.uploadIcon} />
                                    <p className={styles.fileName}>Select Spreadsheet</p>
                                    <p className={styles.fileHint}>Standard Microsoft Excel formats</p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                        {uploading && (
                            <div className={styles.progressBar}>
                                <div className={styles.progressFill}></div>
                            </div>
                        )}
                    </div>
                </div>

                <button type="submit" className="btn btn-primary btn-large" style={{ width: '100%', marginTop: '2rem' }} disabled={uploading}>
                    {uploading ? 'Processing Dataset...' : 'Initiate Bulk Upload'} <ChevronRight size={18} style={{ marginLeft: '8px' }} />
                </button>
            </form>
        </motion.div>
    );
};

export default UploadExcelForm;
