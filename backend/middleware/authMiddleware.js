const { verifyToken } = require("../config/jwt");

const authMiddleware = (req, res, next) => {
    // Get token from header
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
