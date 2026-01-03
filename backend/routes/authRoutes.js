const express = require("express");
const passport = require("passport");
const { generateToken } = require("../config/jwt");
const Faculty = require("../models/Faculty");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   GET CURRENT LOGGED USER
========================= */
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await Faculty.findById(req.user.userId).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: req.user.role,
      authType: req.user.authType
    });
  } catch (err) {
    console.error("AUTH /ME ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* =========================
   GOOGLE OAUTH ROUTES
========================= */
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: "/login" }),
  (req, res) => {
    const token = generateToken(req.user._id, "faculty");

    res.redirect(
      `${process.env.CLIENT_URL}/login/faculty?token=${token}&user=${encodeURIComponent(
        JSON.stringify({
          id: req.user._id,
          name: req.user.name,
          email: req.user.email,
        })
      )}`
    );
  }
);

module.exports = router;
