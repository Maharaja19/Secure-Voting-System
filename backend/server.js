const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const session = require('express-session');
const connectDB = require("./config/db");
const path = require("path");
const mongoose = require("mongoose");

// Security imports
const { initRedis } = require('./cache/redisClient');
const { sanitizeMiddleware } = require('./middleware/sanitizeMiddleware');
const { httpsEnforcement, getSecureCookieOptions, hstsMiddleware } = require('./middleware/httpsEnforcement');
const { getHelmetMiddleware } = require('./middleware/helmetConfig');

dotenv.config();

const {
  getAllowedOrigins,
  buildCorsOptions,
  rejectUntrustedOrigins,
  getSessionSecret,
  assertJwtSecretStrength,
  buildTrustProxy
} = require('./security/securityConfig');

// Mongoose query debugging prints full query filters/documents (voter PII, OTP hashes,
// biometric ciphertext). Only allow it when explicitly requested outside production.
mongoose.set("debug", process.env.MONGOOSE_DEBUG === 'true' && process.env.NODE_ENV !== 'production');

// Fail closed at startup if production secrets are missing or weak.
assertJwtSecretStrength();
const SESSION_SECRET = getSessionSecret();
if (process.env.NODE_ENV === 'production') {
  // Biometric templates must never be stored unencrypted.
  require('./services/encryptionService').assertEncryptionConfigured();
  // The face service authenticates the backend with a shared token (H3).
  if (!process.env.ML_SERVICE_TOKEN || process.env.ML_SERVICE_TOKEN.length < 32) {
    throw new Error('ML_SERVICE_TOKEN must be set to a random value of at least 32 characters in production');
  }
}

// Load passport after dotenv
const passport = require("./config/passport");
const {
  scheduleReportGeneration,
  scheduleResultsEmails
} = require("./services/pdfScheduler");


// Routes
const commissionerRoutes = require("./routes/commissionerRoutes");
const voterAuthRoutes = require("./routes/voterAuthRoutes");
const electionRoutes = require("./routes/electionRoutes");
const authRoutes = require("./routes/authRoutes");
const voterRoutes = require("./routes/voterRoutes");
const faceRoutes = require("./routes/faceRoutes");

connectDB();

// Watch elections collection for any change stream events (Phase 7)
mongoose.connection.once("open", async () => {
  // Voting requires multi-document transactions (replica set / Atlas). Voting
  // fails closed (503) without them; warn operators at startup.
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      console.error('[Voting] MongoDB is a standalone server: transactions are unavailable and voting will be refused. Use a replica set.');
    }
    // The ballot collection must be created as a clustered collection before first insert.
    await require('./services/ballotService').ensureVotingCollections();
  } catch (err) {
    console.error('[Voting] Startup checks failed:', err.message);
  }

  console.log("Setting up Change Stream watcher on 'elections' collection...");
  try {
    const changeStream = mongoose.connection.collection('elections').watch();
    changeStream.on('change', (change) => {
      // Log only metadata: operation, document id and the NAMES of changed fields.
      // Field values / full documents are never logged (they include tallies,
      // referral codes and other election data).
      const changedFields = change.updateDescription
        ? Object.keys(change.updateDescription.updatedFields || {})
            .map((f) => f.replace(/\.\d+(?=\.|$)/g, '.[n]'))
        : [];
      console.log(
        `[ChangeStream] elections ${change.operationType} id=${change.documentKey?._id}` +
        (changedFields.length ? ` fields=${[...new Set(changedFields)].join(',')}` : '')
      );
    });
    changeStream.on('error', (err) => {
      console.error("Change Stream watcher error:", err.message);
    });
    console.log("Change Stream watcher active.");
  } catch (err) {
    console.error("Failed to start Change Stream watcher:", err);
  }
});

// Initialize Redis (only connect if enabled in environment)
if (process.env.REDIS_ENABLED === "true") {
  require('./cache/redisClient').initRedis();
} else {
  console.log("Redis disabled by configuration");
}

const app = express();

// Trust only the configured reverse proxy hop(s) so req.ip (used by rate limiting
// and audit logs) is the real client address and cannot be spoofed with
// X-Forwarded-For by direct clients. Default 'loopback' matches nginx on the same host.
// See security/securityConfig.js#buildTrustProxy (M4): loopback (nginx) plus,
// behind CloudFront, its published ranges from TRUST_PROXY_CLOUDFRONT_RANGES_FILE.
// Spoofable values ("true", hop counts) and malformed entries fail startup.
const trustProxy = buildTrustProxy();
app.set('trust proxy', trustProxy);
if (process.env.NODE_ENV === 'production' && !process.env.TRUST_PROXY_CLOUDFRONT_RANGES_FILE &&
    /cloudfront\.net/i.test(process.env.CLIENT_URL || '')) {
  console.warn('[Proxy] CloudFront front-end detected but TRUST_PROXY_CLOUDFRONT_RANGES_FILE is not set: per-IP rate limits will key on CloudFront edge addresses.');
}
console.log(`[Proxy] trusted proxy entries: ${trustProxy === false ? 0 : trustProxy.length}`);

// Security middleware - HTTPS enforcement and Helmet headers
app.use(getHelmetMiddleware());
app.use(httpsEnforcement);
app.use(hstsMiddleware);

// CORS Configuration: explicit allow-list from CLIENT_URL / CORS_ALLOWED_ORIGINS.
// Unknown origins get no CORS headers and are rejected with 403.
const allowedOrigins = getAllowedOrigins();
if (allowedOrigins.length === 0) {
  console.warn('[CORS] No allowed origins configured (set CLIENT_URL / CORS_ALLOWED_ORIGINS). Cross-origin browser requests will be rejected.');
} else {
  console.log(`[CORS] Allowed origins: ${allowedOrigins.join(', ')}`);
}
app.use(cors(buildCorsOptions(allowedOrigins)));
app.use(rejectUntrustedOrigins(allowedOrigins));

// Face endpoints carry image frames (liveness sequences); everything else keeps
// the default 100 kB limit. Must be registered before the global parser.
app.use('/api/face', express.json({ limit: '4mb' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Security middleware
app.use(sanitizeMiddleware);

// Session middleware
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: getSecureCookieOptions()
}));

// Passport
app.use(passport.initialize());
app.use(passport.session());

// Routes
app.use("/api/commissioner", commissionerRoutes);
app.use("/api/voter", voterAuthRoutes);
app.use("/api/election", electionRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/voters", voterRoutes);
app.use("/api/face", faceRoutes);

// PDF reports are NOT served statically: they contain voter names, e-mails and
// participation. Owners download them via GET /api/election/:id/report (H7).

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
    service: "voting-backend"
  });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    // scheduleReportGeneration();
    // console.log("PDF auto-generation scheduler started");
    // scheduleResultsEmails();
    // console.log("Results email scheduler started");
    console.log("Schedulers DISABLED for debugging");
  });
}

module.exports = app;
