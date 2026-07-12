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

/* =========================
   GOOGLE OAUTH LOGIN
========================= */
router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    prompt: "select_account"
  })
);

/* =========================
   GOOGLE OAUTH CALLBACK
========================= */
router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${process.env.CLIENT_URL}/login?error=google_failed`,
    session: true
  }),
  (req, res) => {
    // SUCCESS
    const token = generateToken(req.user._id, "commissioner");

    res.redirect(
      `${process.env.CLIENT_URL}/login/commissioner?token=${token}&user=${encodeURIComponent(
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
