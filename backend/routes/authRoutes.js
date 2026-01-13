const express = require("express");
const passport = require("passport");
const { generateToken } = require("../config/jwt");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   GET CURRENT LOGGED USER
========================= */
router.get("/me", authMiddleware, async (req, res) => {
  res.json(req.user);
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
    const token = generateToken(req.user._id, "faculty");

    res.redirect(
      `${process.env.CLIENT_URL}/login/faculty?token=${token}&user=${encodeURIComponent(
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
