import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import Navbar from '../components/Navbar';
import CreateElectionForm from '../components/CreateElectionForm';
import ElectionList from '../components/ElectionList';
import UploadExcelForm from '../components/UploadExcelForm';
import VoterManagement from '../components/VoterManagement';
import { LayoutDashboard, PlusCircle, Upload, BarChart2, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/Dashboard.module.css';
import debugAuth from '../utils/debugAuth';

const FacultyDashboard = () => {
    const [activeTab, setActiveTab] = useState('overview');
    
    useEffect(() => {
        // Debug authentication state on mount
        console.log('Faculty Dashboard mounted');
        debugAuth();
    }, []);

    const tabVariants = {
        hidden: { opacity: 0, x: 10 },
        visible: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -10 }
    };

    return (
        <div className={styles.dashboard}>
            <Navbar role="faculty" />

            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={styles.container}
            >
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Welcome, Administrator</h1>
                        <p className={styles.subtitle}>System oversight and election management</p>
                    </div>
                </div>

                <div className={styles.layout}>
                    {/* Sidebar Navigation */}
                    <aside className={styles.sidebar}>
                        <nav className={styles.sidebarNav}>
                            <NavButton
                                active={activeTab === 'overview'}
                                onClick={() => setActiveTab('overview')}
                                icon={<LayoutDashboard size={20} />}
                                label="Live Overview"
                            />
                            <NavButton
                                active={activeTab === 'create'}
                                onClick={() => setActiveTab('create')}
                                icon={<PlusCircle size={20} />}
                                label="New Election"
                            />
                            <NavButton
                                active={activeTab === 'upload'}
                                onClick={() => setActiveTab('upload')}
                                icon={<Upload size={20} />}
                                label="Data Importer"
                            />
                            <NavButton
                                active={activeTab === 'voters'}
                                onClick={() => setActiveTab('voters')}
                                icon={<Users size={20} />}
                                label="Voter Registry"
                            />
                            <NavButton
                                active={activeTab === 'results'}
                                onClick={() => setActiveTab('results')}
                                icon={<BarChart2 size={20} />}
                                label="Final Reports"
                            />
                        </nav>
                    </aside>

                    {/* Main Content Area */}
                    <main className={styles.mainContent}>
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                variants={tabVariants}
                                transition={{ duration: 0.3 }}
                            >
                                {activeTab === 'overview' && <ElectionList />}
                                {activeTab === 'create' && <CreateElectionForm onSuccess={() => setActiveTab('overview')} />}
                                {activeTab === 'upload' && <UploadExcelForm />}
                                {activeTab === 'voters' && <VoterManagement />}
                                {activeTab === 'results' && (
                                    <div className="card">
                                        <h2 style={{ fontWeight: 800, marginBottom: '1rem' }}>Election Intelligence</h2>
                                        <p style={{ color: 'var(--text-secondary)' }}>Select an election from the dashboard to view detailed analytics and certified results.</p>
                                        <button
                                            className="btn btn-primary"
                                            onClick={() => setActiveTab('overview')}
                                            style={{ marginTop: '2rem' }}
                                        >
                                            Return to Overview
                                        </button>
                                    </div>
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </main>
                </div>
            </motion.div>
        </div>
    );
};

const NavButton = ({ active, onClick, icon, label }) => (
    <motion.button
        whileHover={{ x: 4 }}
        whileTap={{ scale: 0.98 }}
        onClick={onClick}
        className={`${styles.navButton} ${active ? styles.navButtonActive : ''}`}
    >
        <span className={styles.navIcon}>{icon}</span>
        <span>{label}</span>
    </motion.button>
);

NavButton.propTypes = {
    active: PropTypes.bool.isRequired,
    onClick: PropTypes.func.isRequired,
    icon: PropTypes.node.isRequired,
    label: PropTypes.string.isRequired
};

export default FacultyDashboard;
