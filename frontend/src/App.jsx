import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import LandingPage from './pages/LandingPage';
import FacultyLogin from './pages/FacultyLogin';
import StudentLogin from './pages/StudentLogin';
import FacultyDashboard from './pages/FacultyDashboard';
import StudentDashboard from './pages/StudentDashboard';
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
        <Route path="/register/faculty" element={<Navigate to="/login/faculty" replace />} />
        <Route path="/login/faculty" element={<PageTransition><FacultyLogin /></PageTransition>} />
        <Route path="/login/student" element={<PageTransition><StudentLogin /></PageTransition>} />

        {/* Faculty Routes */}
        <Route element={<ProtectedRoute allowedRoles={['faculty']} />}>
          <Route path="/dashboard/faculty" element={<PageTransition><FacultyDashboard /></PageTransition>} />
        </Route>

        {/* Student Routes */}
        <Route element={<ProtectedRoute allowedRoles={['student']} />}>
          <Route path="/face-verification" element={<PageTransition><FaceVerification /></PageTransition>} />
          <Route path="/dashboard/student" element={<PageTransition><StudentDashboard /></PageTransition>} />
        </Route>

        {/* Election Details Page - accessible to both faculty and students */}
        <Route element={<ProtectedRoute allowedRoles={['faculty', 'student']} />}>
          <Route path="/election/:electionId" element={<PageTransition><ElectionDetailsPage /></PageTransition>} />
        </Route>

        {/* Results Page - accessible to both faculty and students */}
        <Route element={<ProtectedRoute allowedRoles={['faculty', 'student']} />}>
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
