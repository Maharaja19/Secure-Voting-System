const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const session = require('express-session');
const connectDB = require("./config/db");
const path = require("path");
const mongoose = require("mongoose");

mongoose.set("debug", true);

// Security imports
const { initRedis } = require('./cache/redisClient');
const { sanitizeMiddleware } = require('./middleware/sanitizeMiddleware');
const { httpsEnforcement, getSecureCookieOptions, hstsMiddleware } = require('./middleware/httpsEnforcement');
const { getHelmetMiddleware } = require('./middleware/helmetConfig');

dotenv.config();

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
mongoose.connection.once("open", () => {
  console.log("Setting up Change Stream watcher on 'elections' collection...");
  try {
    const changeStream = mongoose.connection.collection('elections').watch();
    changeStream.on('change', (change) => {
      console.log(`\n🚨 [MONGODB CHANGE STREAM EVENT]`);
      console.log(`Timestamp: ${new Date().toISOString()}`);
      console.log(`Operation Type: ${change.operationType}`);
      console.log(`Document Key: ${JSON.stringify(change.documentKey)}`);
      if (change.updateDescription) {
        console.log(`Updated Fields: ${JSON.stringify(change.updateDescription.updatedFields, null, 2)}`);
        console.log(`Removed Fields: ${JSON.stringify(change.updateDescription.removedFields, null, 2)}`);
      }
      if (change.fullDocument) {
        console.log(`Full Document: ${JSON.stringify(change.fullDocument, null, 2)}`);
      }
      console.log(`===========================================\n`);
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

// Security middleware - HTTPS enforcement and Helmet headers
app.use(getHelmetMiddleware());
app.use(httpsEnforcement);
app.use(hstsMiddleware);

// CORS Configuration
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  process.env.CLIENT_URL
].filter(Boolean);

console.log(`[CORS] Configured for origins: ${allowedOrigins.join(', ')}`);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // In development or localhost access, allow origin
      if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true // ✅ JWT, cookies
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Security middleware
app.use(sanitizeMiddleware);

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback_secret_key',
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

// Serve PDF reports
app.use("/reports", express.static(path.join(__dirname, "reports")));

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
