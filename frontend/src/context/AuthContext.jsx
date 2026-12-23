import { createContext, useState, useEffect, useContext } from 'react';
import api from '../services/api';
import PropTypes from 'prop-types';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [role, setRole] = useState(null);
    const [token, setToken] = useState(localStorage.getItem('token'));
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (token) {
            // Decode token or fetch profile? 
            // For simplicity, we persist user data in localStorage usually, but here we might just trust the token exists.
            // However, we need 'role' to reroute.
            const storedRole = localStorage.getItem('role');
            const storedUser = localStorage.getItem('user');

            if (storedRole && storedUser) {
                setRole(storedRole);
                setUser(JSON.parse(storedUser));
            }
        }
        setLoading(false);
    }, [token]);

    // Function to update face verification status
    const updateFaceVerification = (verified) => {
        if (user) {
            const updatedUser = { ...user, faceVerified: verified };
            setUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
        }
    };

    // Update user context state and localStorage
    const updateUser = (fields) => {
        if (user) {
            const updatedUser = { ...user, ...fields };
            setUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
        }
    };

    // Removed manual registration - using Google OAuth only

    const loginCommissioner = async (email, password) => {
        try {
            const { data } = await api.post('/commissioner/login', { email, password });
            localStorage.setItem('token', data.token);
            localStorage.setItem('role', data.role);
            localStorage.setItem('user', JSON.stringify(data.user));
            setToken(data.token);
            setRole(data.role);
            setUser(data.user);
            return { success: true };
        } catch (error) {
            return {
                success: false,
                message: error.response?.data?.message || 'Login failed'
            };
        }
    };

    // Step 1 (OTP-first): request a verification code. No token is issued here;
    // the response is identical whether or not the e-mail is registered.
    const loginVoter = async (email, referralCode) => {
        try {
            const { data } = await api.post('/voter/login', { email, referralCode });
            return { success: true, challengeId: data.challengeId, message: data.message };
        } catch (error) {
            return {
                success: false,
                message: error.response?.data?.message || 'Login failed'
            };
        }
    };

    // Step 2: verify the code. The voter session token is issued only here.
    const verifyVoterOtp = async (challengeId, otp) => {
        try {
            const { data } = await api.post('/voter/verify-otp', { challengeId, otp });
            localStorage.setItem('token', data.token);
            localStorage.setItem('role', data.role);
            localStorage.setItem('user', JSON.stringify(data.user));
            setToken(data.token);
            setRole(data.role);
            setUser(data.user);
            return { success: true, user: data.user };
        } catch (error) {
            return {
                success: false,
                status: error.response?.status,
                message: error.response?.data?.message || 'Verification failed'
            };
        }
    };

    const logout = async () => {
        // Best-effort server-side revocation (effective when Redis is enabled);
        // local credentials are cleared regardless of the outcome.
        try {
            if (localStorage.getItem('token')) {
                await api.post('/auth/logout');
            }
        } catch {
            // ignore: logout must always complete locally
        }
        localStorage.removeItem('token');
        localStorage.removeItem('role');
        localStorage.removeItem('user');
        setToken(null);
        setRole(null);
        setUser(null);
        window.location.href = '/'; // Hard reload to clear states
    };

    const isAuthenticated = !!token;

    return (
        <AuthContext.Provider value={{
            user,
            role,
            token,
            loginCommissioner,
            loginVoter,
            verifyVoterOtp,
            logout,
            isAuthenticated,
            loading,
            updateFaceVerification,
            updateUser
        }}>
            {children}
        </AuthContext.Provider>
    );
};

AuthProvider.propTypes = {
    children: PropTypes.node.isRequired
};