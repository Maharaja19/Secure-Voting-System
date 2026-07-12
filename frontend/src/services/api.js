import axios from 'axios';

// ⚠️ VITE_API_URL must be set in .env.production or deployment environment
// For CloudFront deployment, use relative paths (/api) since frontend and API share the same origin
const apiBaseUrl = import.meta.env.VITE_API_URL
    ? `${import.meta.env.VITE_API_URL}/api`
    : (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
    console.warn('⚠️ WARNING: VITE_API_URL is not set in production environment. Using relative path /api');
}

const api = axios.create({
    baseURL: apiBaseUrl,
    // Include cookies for session-based authentication
    withCredentials: true,
    // Remove default Content-Type to let axios set it automatically based on request data
});

// Add a request interceptor
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers['Authorization'] = `Bearer ${token}`;
        }
        // For FormData, let browser set Content-Type with boundary
        if (config.data instanceof FormData) {
            delete config.headers['Content-Type'];
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Add a response interceptor
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            // Clear token if unauthorized
            // localStorage.removeItem('token');
            // window.location.href = '/login'; 
            // Commented out to prevent redirect loops during dev, better to handle in context
        }
        return Promise.reject(error);
    }
);

export default api;