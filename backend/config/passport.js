const passport = require('passport');
const Faculty = require('../models/Faculty');

// Only configure Google OAuth if credentials are provided
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CALLBACK_URL) {
  const GoogleStrategy = require('passport-google-oauth20').Strategy;
  
  passport.use(new GoogleStrategy({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        // Check if email is verified
        if (!profile.emails || !profile.emails[0].verified) {
          return done(null, false, { message: 'Email not verified' });
        }

        const email = profile.emails[0].value;
        
        // Check if faculty already exists
        let faculty = await Faculty.findOne({ email });
        
        if (faculty) {
          // Faculty exists, return the faculty
          return done(null, faculty);
        } else {
          // Faculty doesn't exist, create new faculty
          const newFaculty = new Faculty({
            name: profile.displayName,
            email: email,
            role: "faculty",
            authMethod: "google"
          });
          
          faculty = await newFaculty.save();
          return done(null, faculty);
        }
      } catch (error) {
        return done(error, null);
      }
    }
  ));
} else {
  console.warn('Google OAuth credentials not found. Google login will be disabled.');
}

// Serialize user
passport.serializeUser((faculty, done) => {
  done(null, faculty.id);
});

// Deserialize user
passport.deserializeUser(async (id, done) => {
  try {
    const faculty = await Faculty.findById(id);
    done(null, faculty);
  } catch (error) {
    done(error, null);
  }
});

module.exports = passport;