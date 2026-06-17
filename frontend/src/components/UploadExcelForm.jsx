import { useState, useEffect } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';
import { FileSpreadsheet, UploadCloud, FileText, ChevronRight, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as XLSX from 'xlsx';
import styles from '../styles/Upload.module.css';

const UploadExcelForm = () => {
    const [elections, setElections] = useState([]);
    const [selectedElection, setSelectedElection] = useState('');
    const [file, setFile] = useState(null);
    const [notifyMethod, setNotifyMethod] = useState('email');
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [loadingElections, setLoadingElections] = useState(true);
    const [resultSummary, setResultSummary] = useState(null);
    const [showSkippedDetails, setShowSkippedDetails] = useState(false);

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

    const downloadSampleExcel = () => {
        const headers = [['Name', 'Email', 'RollNo', 'Phone']];
        const sampleData = [
            ['John Doe', 'john.doe@college.edu', '2026CS101', '9876543210'],
            ['Jane Smith', 'jane.smith@college.edu', '2026CS102', '9876543211']
        ];
        const ws = XLSX.utils.aoa_to_sheet([...headers, ...sampleData]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'VotersTemplate');
        XLSX.writeFile(wb, 'sample_voters.xlsx');
    };

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!selectedElection || !file) { toast.error("Select election and file"); return; }
        
        const formData = new FormData();
        formData.append('electionId', selectedElection);
        formData.append('notifyMethod', notifyMethod);
        formData.append('file', file);
        
        setUploading(true);
        setProgress(10);
        setResultSummary(null);
        setShowSkippedDetails(false);

        const progressInterval = setInterval(() => {
            setProgress((prev) => {
                if (prev >= 90) return 90;
                return prev + 10;
            });
        }, 150);

        try {
            const { data } = await api.post('/commissioner/upload', formData);
            clearInterval(progressInterval);
            setProgress(100);
            
            toast.success(data.message || 'Imported Successfully');
            setResultSummary(data);
            setFile(null);
            document.getElementById('file-upload').value = null;
        } catch (error) {
            clearInterval(progressInterval);
            setProgress(0);
            toast.error(error.response?.data?.message || 'Upload failed');
        } finally {
            setTimeout(() => {
                setUploading(false);
            }, 600);
        }
    };

    return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={styles.uploadCard}>
            <div className={styles.header}>
                <div className={styles.iconWrapper}>
                    <FileSpreadsheet size={36} />
                </div>
                <h2 className={styles.title}>Voter Registration</h2>
                <p className={styles.subtitle}>Import bulk voter data via Excel spreadsheet.</p>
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                        <label className="form-label" style={{ margin: 0 }}>DOCUMENT UPLOAD (.XLSX)</label>
                        <button 
                            type="button" 
                            className={styles.downloadSampleBtn}
                            onClick={downloadSampleExcel}
                        >
                            <Download size={14} /> Download Sample Excel
                        </button>
                    </div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'block' }}>
                        <strong style={{ color: 'var(--error-text)' }}>⚠ ALL FIELDS REQUIRED:</strong> Name | Email | RollNo | Phone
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
                            <div style={{ width: '100%', marginTop: '1rem' }}>
                                <div className={styles.progressBar}>
                                    <div className={styles.progressFill} style={{ width: `${progress}%`, animation: 'none' }}></div>
                                </div>
                                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem', display: 'block', textAlign: 'center' }}>
                                    Uploading & parsing dataset... {progress}%
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                <button type="submit" className="btn btn-primary btn-large" style={{ width: '100%', marginTop: '1.5rem' }} disabled={uploading}>
                    {uploading ? 'Processing Dataset...' : 'Initiate Bulk Upload'} <ChevronRight size={18} style={{ marginLeft: '8px' }} />
                </button>
            </form>

            <AnimatePresence>
                {resultSummary && (
                    <motion.div 
                        initial={{ opacity: 0, height: 0 }} 
                        animate={{ opacity: 1, height: 'auto' }} 
                        exit={{ opacity: 0, height: 0 }}
                        className={styles.summaryCard}
                    >
                        <h3 className={styles.summaryTitle}>Imported Successfully</h3>
                        <p className={styles.summaryMessage}>The spreadsheet parse has completed.</p>
                        
                        <div className={styles.statsGrid}>
                            <div className={styles.statBox}>
                                <span className={styles.statVal}>{resultSummary.totalRows}</span>
                                <span className={styles.statLabel}>Total Rows</span>
                            </div>
                            <div className={styles.statBox}>
                                <span className={`${styles.statVal} ${styles.statSuccess}`}>{resultSummary.studentsAdded}</span>
                                <span className={styles.statLabel}>Imported</span>
                            </div>
                            <div className={styles.statBox}>
                                <span className={`${styles.statVal} ${styles.statWarning}`}>{resultSummary.skippedRows}</span>
                                <span className={styles.statLabel}>Skipped</span>
                            </div>
                        </div>

                        {resultSummary.skippedDetails && resultSummary.skippedDetails.length > 0 && (
                            <div className={styles.skippedSection}>
                                <button 
                                    type="button" 
                                    className={styles.skippedToggle}
                                    onClick={() => setShowSkippedDetails(!showSkippedDetails)}
                                >
                                    {showSkippedDetails ? 'Hide Reasons' : 'Show Reasons'} ({resultSummary.skippedDetails.length} skipped)
                                </button>
                                {showSkippedDetails && (
                                    <ul className={styles.skippedList}>
                                        {resultSummary.skippedDetails.map((item, idx) => (
                                            <li key={idx} className={styles.skippedItem}>
                                                <span className={styles.skippedRowId}>{item.row}</span>: <span className={styles.skippedReason}>{item.reason}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default UploadExcelForm;
