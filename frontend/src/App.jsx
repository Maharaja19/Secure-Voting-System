import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import LandingPage from './pages/LandingPage';
import ElectionCommissionerLogin from './pages/ElectionCommissionerLogin';
import VoterLogin from './pages/VoterLogin';
import ElectionCommissionerDashboard from './pages/ElectionCommissionerDashboard';
import VoterDashboard from './pages/VoterDashboard';
import FaceVerification from './pages/FaceVerification';
import ElectionResultsPage from './pages/ElectionResultsPage';
import ElectionDetailsPage from './pages/ElectionDetailsPage';
import ProtectedRoute from './components/ProtectedRoute';
import PageTransition from './components/PageTransition';
import { AuthProvider } from './context/AuthContext';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
        <Route path="/register/commissioner" element={<Navigate to="/login/commissioner" replace />} />
        <Route path="/login/commissioner" element={<PageTransition><ElectionCommissionerLogin /></PageTransition>} />
        <Route path="/login/voter" element={<PageTransition><VoterLogin /></PageTransition>} />

        {/* Election Commissioner Routes */}
        <Route element={<ProtectedRoute allowedRoles={['commissioner']} />}>
          <Route path="/dashboard/commissioner" element={<PageTransition><ElectionCommissionerDashboard /></PageTransition>} />
        </Route>

        {/* Voter Routes */}
        <Route element={<ProtectedRoute allowedRoles={['voter']} />}>
          <Route path="/face-verification" element={<PageTransition><FaceVerification /></PageTransition>} />
          <Route path="/dashboard/voter" element={<PageTransition><VoterDashboard /></PageTransition>} />
        </Route>

        {/* Election Details Page - accessible to both commissioner and voters */}
        <Route element={<ProtectedRoute allowedRoles={['commissioner', 'voter']} />}>
          <Route path="/election/:electionId" element={<PageTransition><ElectionDetailsPage /></PageTransition>} />
        </Route>

        {/* Results Page - accessible to both commissioner and voters */}
        <Route element={<ProtectedRoute allowedRoles={['commissioner', 'voter']} />}>
          <Route path="/election/:electionId/results" element={<PageTransition><ElectionResultsPage /></PageTransition>} />
        </Route>

        {/* Catch all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <AnimatedRoutes />
      </Router>
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar theme="colored" />
    </AuthProvider>
  );
}

export default App;
