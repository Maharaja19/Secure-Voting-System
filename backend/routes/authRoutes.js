const express = require("express");
const passport = require("passport");
const { generateToken } = require("../config/jwt");
const authMiddleware = require("../middleware/authMiddleware");
const { revokeToken, removeTokenFromUser } = require("../services/tokenRevocation");

const router = express.Router();

/* =========================
   GET CURRENT LOGGED USER
========================= */
router.get("/me", authMiddleware, async (req, res) => {
  res.json(req.user);
});

/* =========================
   LOGOUT (Revoke Token)
========================= */
router.post("/logout", authMiddleware, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.split(" ")[1];
      
      // Remove token from user's active tokens
      await removeTokenFromUser(token, req.user.userId);
      
      // Revoke the token
      await revokeToken(token, 'logout');
      
      console.log(`User ${req.user.userId} logged out, token revoked`);
    }

    res.json({ 
      message: "Logged out successfully",
      success: true
    });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ 
      message: "Logout failed",
      success: false
    });
  }
});

const getClientUrl = (req) => {
  const host = req.get("host") || "";
  const referer = req.get("referer") || req.get("origin") || "";
  if (host.includes("localhost") || host.includes("127.0.0.1") || referer.includes("localhost") || referer.includes("127.0.0.1")) {
    return "http://localhost:3000";
  }
  return process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net";
};

const getCallbackUrl = (req) => {
  const host = req.get("host") || "";
  const referer = req.get("referer") || req.get("origin") || "";
  if (host.includes("localhost") || host.includes("127.0.0.1") || referer.includes("localhost") || referer.includes("127.0.0.1")) {
    return "http://localhost:5000/api/auth/google/callback";
  }
  return process.env.GOOGLE_CALLBACK_URL || "https://d3uiapcq065by7.cloudfront.net/api/auth/google/callback";
};

/* =========================
   GOOGLE OAUTH LOGIN
========================= */
router.get(
  "/google",
  (req, res, next) => {
    const callbackURL = getCallbackUrl(req);
    passport.authenticate("google", {
      scope: ["profile", "email"],
      prompt: "select_account",
      callbackURL
    })(req, res, next);
  }
);

/* =========================
   GOOGLE OAUTH CALLBACK
========================= */
router.get(
  "/google/callback",
  (req, res, next) => {
    const callbackURL = getCallbackUrl(req);
    const clientUrl = getClientUrl(req);

    passport.authenticate("google", {
      callbackURL,
      failureRedirect: `${clientUrl}/login/commissioner?error=google_failed`,
      session: true
    })(req, res, next);
  },
  (req, res) => {
    // SUCCESS
    const token = generateToken(req.user._id, "commissioner");
    const clientUrl = getClientUrl(req);

    res.redirect(
      `${clientUrl}/login/commissioner?token=${token}&user=${encodeURIComponent(
        JSON.stringify({
          id: req.user._id,
          name: req.user.name,
          email: req.user.email
        })
      )}`
    );
  }
);

module.exports = router;
