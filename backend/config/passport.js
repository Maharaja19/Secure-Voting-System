const passport = require("passport");
const ElectionCommissioner = require("../models/ElectionCommissioner");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

// ⚠️ Fail-fast if Google OAuth credentials missing in production
if (process.env.NODE_ENV === 'production') {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_CALLBACK_URL) {
    throw new Error('Google OAuth credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL) must be set in production');
  }
}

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

          let commissioner = await ElectionCommissioner.findOne({ email });

          if (!commissioner) {
            commissioner = await ElectionCommissioner.create({
              name: profile.displayName,
              email,
              role: "commissioner",
              authMethod: "google"
            });
          }

          return done(null, commissioner);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
  console.log("GOOGLE_CALLBACK_URL:", process.env.GOOGLE_CALLBACK_URL);
  console.log("CLIENT_URL:", process.env.CLIENT_URL);
  console.log("CLIENT_ID exists:", !!process.env.GOOGLE_CLIENT_ID);
  console.log("CLIENT_SECRET exists:", !!process.env.GOOGLE_CLIENT_SECRET);
} else {
  console.warn("Google OAuth credentials missing. Google login disabled.");
}

// Required for session-based passport
passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await ElectionCommissioner.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

module.exports = passport;