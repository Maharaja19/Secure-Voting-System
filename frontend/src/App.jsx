import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import FacultyLogin from './pages/FacultyLogin';
import StudentLogin from './pages/StudentLogin';
import FacultyDashboard from './pages/FacultyDashboard';
import StudentDashboard from './pages/StudentDashboard';
import ElectionResultsPage from './pages/ElectionResultsPage';
import ElectionDetailsPage from './pages/ElectionDetailsPage';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/register/faculty" element={<Navigate to="/login/faculty" replace />} />
          <Route path="/login/faculty" element={<FacultyLogin />} />
          <Route path="/login/student" element={<StudentLogin />} />
          
          {/* Faculty Routes */}
          <Route element={<ProtectedRoute allowedRoles={['faculty']} />}>
            <Route path="/dashboard/faculty" element={<FacultyDashboard />} />
          </Route>
          
          {/* Student Routes */}
          <Route element={<ProtectedRoute allowedRoles={['student']} />}>
            <Route path="/dashboard/student" element={<StudentDashboard />} />
          </Route>
          
          {/* Election Details Page - accessible to both faculty and students */}
          <Route element={<ProtectedRoute allowedRoles={['faculty', 'student']} />}>
            <Route path="/election/:electionId" element={<ElectionDetailsPage />} />
          </Route>
          
          {/* Results Page - accessible to both faculty and students */}
          <Route element={<ProtectedRoute allowedRoles={['faculty', 'student']} />}>
            <Route path="/election/:electionId/results" element={<ElectionResultsPage />} />
          </Route>
          
          {/* Catch all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar theme="colored" />
    </AuthProvider>
  );
}

export default App;