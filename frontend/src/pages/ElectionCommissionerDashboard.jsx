import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import Navbar from '../components/Navbar';
import CreateElectionForm from '../components/CreateElectionForm';
import ElectionList from '../components/ElectionList';
import UploadExcelForm from '../components/UploadExcelForm';
import VoterManagement from '../components/VoterManagement';
import ElectionReports from '../components/ElectionReports';
import LiveElectionStats from '../components/LiveElectionStats';
import RealTimeClock from '../components/RealTimeClock';
import { LayoutDashboard, PlusCircle, Upload, BarChart2, Users, Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from '../styles/Dashboard.module.css';
import debugAuth from '../utils/debugAuth';

const ElectionCommissionerDashboard = () => {
    const [activeTab, setActiveTab] = useState('overview');
    
    useEffect(() => {
        // Debug authentication state on mount
        console.log('Election Commissioner Dashboard mounted');
        debugAuth();
    }, []);

    const tabVariants = {
        hidden: { opacity: 0, x: 10 },
        visible: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -10 }
    };

    return (
        <div className={styles.dashboard}>
            <Navbar role="commissioner" />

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
                    <RealTimeClock variant="full" showSeconds={true} />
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
                                active={activeTab === 'live-stats'}
                                onClick={() => setActiveTab('live-stats')}
                                icon={<Activity size={20} />}
                                label="Live Stats"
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
                                {activeTab === 'live-stats' && <LiveElectionStats />}
                                {activeTab === 'create' && <CreateElectionForm onSuccess={() => setActiveTab('overview')} />}
                                {activeTab === 'upload' && <UploadExcelForm />}
                                {activeTab === 'voters' && <VoterManagement />}
                                {activeTab === 'results' && <ElectionReports />}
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

export default ElectionCommissionerDashboard;
