// middleware/roleMiddleware.js

const roleMiddleware = (allowedRoles) => {
    return (req, res, next) => {
        // req.user comes from authMiddleware
        const userRole = req.user.role;
        
        if (!allowedRoles.includes(userRole)) {
            return res.status(403).json({
                message: "Access denied: insufficient permissions"
            });
        }
        next();
    };
};

module.exports = roleMiddleware;
