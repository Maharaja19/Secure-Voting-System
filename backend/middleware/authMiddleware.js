const { verifyToken } = require("../config/jwt");

const authMiddleware = (req, res, next) => {
    // First check if user is authenticated via Passport session (Google OAuth)
    if (req.user && req.isAuthenticated()) {
        // User is authenticated via session, ensure consistent structure for downstream middleware
        // Add userId field to match JWT structure
        req.user.userId = req.user._id;
        next();
        return;
    }

    // If not authenticated via session, check for JWT token in header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "No token, authorization denied" });
    }

    try {
        const token = authHeader.split(" ")[1];
        const decoded = verifyToken(token);

        if (!decoded) {
            return res.status(401).json({ message: "Token is not valid" });
        }

        req.user = decoded; // { userId, role }
        next();
    } catch (err) {
        console.error("Auth Middleware Error:", err);
        res.status(500).json({ message: "Server Error" });
    }
};

module.exports = authMiddleware;
