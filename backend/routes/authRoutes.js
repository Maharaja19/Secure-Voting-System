const express = require('express');
const passport = require('passport');
const { generateToken } = require('../config/jwt');
const Faculty = require('../models/Faculty');

const router = express.Router();

// Only register Google OAuth routes if credentials are provided
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CALLBACK_URL) {
  // Google OAuth authentication route
  router.get('/google', 
    passport.authenticate('google', { scope: ['profile', 'email'] })
  );

  // Google OAuth callback route
  router.get('/google/callback', 
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req, res) => {
      // Generate JWT token
      const token = generateToken(req.user._id, 'faculty');
      
      // Redirect to frontend with token
      res.redirect(`${process.env.CLIENT_URL}/login/faculty?token=${token}&user=${encodeURIComponent(JSON.stringify({
        id: req.user._id,
        name: req.user.name,
        email: req.user.email
      }))}`);
    }
  );
} else {
  // Return error responses if Google OAuth is not configured
  router.get('/google', (req, res) => {
    res.status(501).json({ message: 'Google OAuth not configured' });
  });
  
  router.get('/google/callback', (req, res) => {
    res.status(501).json({ message: 'Google OAuth not configured' });
  });
}

module.exports = router;