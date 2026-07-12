const { verifyToken } = require("../config/jwt");
const { logAuditEvent } = require("../services/auditService");
const { isTokenRevoked, trackToken } = require("../services/tokenRevocation");

const authMiddleware = async (req, res, next) => {
  // 🔐 JWT FIRST (PRIMARY AUTH METHOD)
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      const token = authHeader.split(" ")[1];
      
      // Check if token is revoked
      const revoked = await isTokenRevoked(token);
      if (revoked) {
        console.warn(`Revoked token used for authentication`);
        return res.status(401).json({ 
          message: "Token has been revoked. Please login again.",
          tokenRevoked: true
        });
      }

      const decoded = verifyToken(token);

      if (!decoded) {
        return res.status(401).json({ message: "Invalid token" });
      }

      req.user = {
        userId: decoded.userId,
        role: decoded.role,
        authType: "jwt"
      };

      // Track token for potential revocation
      await trackToken(token, decoded.userId);

      return next();
    } catch (err) {
      console.error("JWT Auth Error:", err);
      return res.status(401).json({ message: "Token verification failed" });
    }
  }

  // 🔐 SESSION AUTH (SECONDARY – Google OAuth only)
  if (req.user && req.user._id) {
    req.user = {
      userId: req.user._id.toString(),
      role: "commissioner",
      authType: "session"
    };
    return next();
  }

  return res.status(401).json({ message: "Unauthorized" });
};

module.exports = authMiddleware;
