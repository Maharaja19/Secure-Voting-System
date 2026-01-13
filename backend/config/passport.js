const passport = require("passport");
const Faculty = require("../models/Faculty");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

if (
  process.env.GOOGLE_CLIENT_ID &&
  process.env.GOOGLE_CLIENT_SECRET &&
  process.env.GOOGLE_CALLBACK_URL
) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          if (!profile.emails || !profile.emails.length) {
            return done(null, false, { message: "No email found" });
          }

          const email = profile.emails[0].value;

          let faculty = await Faculty.findOne({ email });

          if (!faculty) {
            faculty = await Faculty.create({
              name: profile.displayName,
              email,
              role: "faculty",
              authMethod: "google"
            });
          }

          return done(null, faculty);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
} else {
  console.warn("Google OAuth credentials missing. Google login disabled.");
}

// Required for session-based passport
passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await Faculty.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

module.exports = passport;