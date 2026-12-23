const express = require("express");
const passport = require("passport");
const { generateToken } = require("../config/jwt");
const authMiddleware = require("../middleware/authMiddleware");
const { revokeToken } = require("../services/tokenRevocation");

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
    // Denylist this token's jti until it would have expired (MongoDB; no Redis needed).
    await revokeToken({ jti: req.user.jti, exp: req.user.exp, userId: req.user.userId }, "logout");
    res.json({
      message: "Logged out successfully",
      success: true
    });
  } catch (error) {
    console.error("Logout error:", error.message);
    res.status(503).json({
      message: "Logout failed",
      success: false
    });
  }
});

const isLocalRequest = (req) => {
  if (process.env.NODE_ENV === "production") return false;
  const host = req.get("host") || "";
  const referer = req.get("referer") || req.get("origin") || "";
  return host.includes("localhost") || host.includes("127.0.0.1") ||
    referer.includes("localhost") || referer.includes("127.0.0.1");
};

const getClientUrl = (req) => {
  if (isLocalRequest(req)) {
    return "http://localhost:3000";
  }
  return process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net";
};

const getCallbackUrl = (req) => {
  if (isLocalRequest(req)) {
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
      // The app authenticates API calls with the JWT. Not creating a persistent
      // passport session removes a second, cookie-based credential that
      // survived frontend logout.
      session: false
    })(req, res, next);
  },
  (req, res) => {
    // SUCCESS
    const token = generateToken(req.user._id, "commissioner");
    const clientUrl = getClientUrl(req);

    // Deliver the token in the URL FRAGMENT, not the query string: fragments are
    // not sent to servers, so the JWT does not reach CDN/nginx access logs or
    // Referer headers. The frontend reads it and immediately clears the URL.
    const fragment = new URLSearchParams({
      token,
      user: JSON.stringify({
        id: req.user._id,
        name: req.user.name,
        email: req.user.email
      })
    }).toString();

    res.set("Cache-Control", "no-store");
    res.set("Referrer-Policy", "no-referrer");
    res.redirect(`${clientUrl}/login/commissioner#${fragment}`);
  }
);

module.exports = router;
