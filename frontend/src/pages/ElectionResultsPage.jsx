import { useParams } from 'react-router-dom';
import EnhancedElectionResults from '../components/EnhancedElectionResults';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

const ElectionResultsPage = () => {
    const { electionId } = useParams();
    const { role } = useAuth();

    return (
        <div>
            <Navbar role={role} />
            <div style={{ maxWidth: '1200px', margin: '0 auto', paddingTop: '2rem', paddingBottom: '4rem', paddingLeft: '1rem', paddingRight: '1rem' }}>
                <div style={{ marginBottom: '2rem' }}>
                    <h1>Election Results</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>View the final results of the election</p>
                </div>
                <EnhancedElectionResults electionId={electionId} />
            </div>
        </div>
    );
};

export default ElectionResultsPage;