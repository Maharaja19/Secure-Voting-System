const { verifyToken } = require("../config/jwt");
const { isTokenRevoked } = require("../services/tokenRevocation");

/**
 * JWT authentication (the only accepted credential).
 *
 * - Signature, algorithm (HS256) and expiry are verified first.
 * - Tokens must carry a jti; revoked jtis (MongoDB denylist) are rejected.
 * - If the revocation check cannot be performed, the request FAILS CLOSED (503).
 * - Voter tokens are only valid if issued after OTP verification (otpVerified).
 * - Passport session cookies are no longer accepted (OAuth issues a JWT).
 */
const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.slice(7).trim();
  const decoded = verifyToken(token);
  if (!decoded || !decoded.jti || !decoded.userId || !decoded.role) {
    return res.status(401).json({ message: "Invalid token" });
  }

  if (decoded.role === "voter" && decoded.otpVerified !== true) {
    return res.status(401).json({ message: "Invalid token" });
  }

  let revoked;
  try {
    revoked = await isTokenRevoked(decoded.jti);
  } catch (err) {
    console.error("Token revocation check unavailable:", err.message);
    return res.status(503).json({ message: "Authentication service temporarily unavailable" });
  }
  if (revoked) {
    return res.status(401).json({
      message: "Token has been revoked. Please login again.",
      tokenRevoked: true
    });
  }

  req.user = {
    userId: String(decoded.userId),
    role: decoded.role,
    jti: decoded.jti,
    exp: decoded.exp,
    electionId: decoded.electionId,
    viewOnly: decoded.viewOnly === true,
    authType: "jwt"
  };
  return next();
};

module.exports = authMiddleware;
