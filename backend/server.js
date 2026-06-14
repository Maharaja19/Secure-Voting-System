const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const session = require('express-session');
const connectDB = require("./config/db");
const path = require("path");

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
const facultyRoutes = require("./routes/facultyRoutes");
const studentRoutes = require("./routes/studentRoutes");
const electionRoutes = require("./routes/electionRoutes");
const authRoutes = require("./routes/authRoutes");
const voterRoutes = require("./routes/voterRoutes");
const faceRoutes = require("./routes/faceRoutes");

connectDB();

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

// CORS
const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
app.use(
  cors({
    origin: clientUrl,
    credentials: true // ✅ JWT, no cookies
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
app.use("/api/faculty", facultyRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/election", electionRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/voters", voterRoutes);
app.use("/api/face", faceRoutes);

// Serve PDF reports
app.use("/reports", express.static(path.join(__dirname, "reports")));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  scheduleReportGeneration();
  console.log("PDF auto-generation scheduler started");
  scheduleResultsEmails();
  console.log("Results email scheduler started");
});
