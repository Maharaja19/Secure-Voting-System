import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import EnhancedElectionResults from '../components/EnhancedElectionResults';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import RealTimeClock from '../components/RealTimeClock';
import ElectionTimeline from '../components/ElectionTimeline';
import api from '../services/api';
import { getElectionStatusFromDates } from '../utils/timeUtilsFrontend';

const ElectionResultsPage = () => {
    const { electionId } = useParams();
    const { role } = useAuth();
    const [election, setElection] = useState(null);

    useEffect(() => {
        const fetchElection = async () => {
            try {
                const { data } = await api.get(`/election/${electionId}/status`);
                setElection(data);
            } catch (err) {
                console.error('Failed to fetch election status', err);
            }
        };
        fetchElection();
    }, [electionId]);

    const status = election 
        ? getElectionStatusFromDates(election.startTime, election.endTime, election.resultTime)
        : 'RESULT_PUBLISHED'; // default fallback for results page

    return (
        <div>
            <Navbar role={role} />
            <div style={{ maxWidth: '1200px', margin: '0 auto', paddingTop: '2rem', paddingBottom: '4rem', paddingLeft: '1rem', paddingRight: '1rem' }}>
                <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                        <h1>Election Results</h1>
                        <p style={{ color: 'var(--text-secondary)' }}>View the final results of the election</p>
                    </div>
                    <RealTimeClock variant="full" showSeconds={true} />
                </div>

                {election && (
                    <ElectionTimeline
                        role={role}
                        currentStatus={status}
                        startTime={election.startTime}
                        endTime={election.endTime}
                        resultTime={election.resultTime}
                    />
                )}

                <EnhancedElectionResults electionId={electionId} />
            </div>
        </div>
    );
};

export default ElectionResultsPage;