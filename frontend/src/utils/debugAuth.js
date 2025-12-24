/**
 * Debug utility to check authentication state
 * Call this from browser console: debugAuth()
 */
export const debugAuth = () => {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    const user = localStorage.getItem('user');
    
    console.group('🔐 Authentication Debug');
    console.log('Token exists:', !!token);
    console.log('Token (first 20 chars):', token ? token.substring(0, 20) + '...' : 'NULL');
    console.log('Role:', role);
    
    try {
        const userData = user ? JSON.parse(user) : null;
        console.log('User data:', userData);
        
        if (token) {
            // Decode JWT (without verification - just to see payload)
            const payload = JSON.parse(atob(token.split('.')[1]));
            console.log('JWT Payload:', payload);
            console.log('Token expires:', new Date(payload.exp * 1000).toLocaleString());
            console.log('Token expired:', new Date(payload.exp * 1000) < new Date());
        }
    } catch (error) {
        console.error('Error parsing user data or token:', error);
    }
    
    console.groupEnd();
    
    return {
        hasToken: !!token,
        role,
        user: user ? JSON.parse(user) : null
    };
};

// Make it globally available in development
if (typeof window !== 'undefined') {
    window.debugAuth = debugAuth;
}

export default debugAuth;
