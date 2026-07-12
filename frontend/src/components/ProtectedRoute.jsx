import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PropTypes from 'prop-types';

const ProtectedRoute = ({ allowedRoles }) => {
    const { token, role, loading } = useAuth();

    // Show loading state while checking auth
    if (loading) {
        return (
            <div style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100vh',
                fontSize: '1.2rem'
            }}>
                Loading...
            </div>
        );
    }

    // If no token, redirect to home
    if (!token) {
        return <Navigate to="/" replace />;
    }

    // If allowedRoles is specified and user's role is not in allowedRoles, redirect appropriately
    if (allowedRoles && !allowedRoles.includes(role)) {
        // Redirect to their own dashboard if they have a role but wrong one
        return <Navigate to={role === 'commissioner' ? '/dashboard/commissioner' : '/dashboard/voter'} replace />;
    }

    // If all checks pass, render the protected content
    return <Outlet />;
};

ProtectedRoute.propTypes = {
    allowedRoles: PropTypes.arrayOf(PropTypes.string)
};

export default ProtectedRoute;