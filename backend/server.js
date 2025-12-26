const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./config/db");
const session = require("express-session");
const path = require("path");

dotenv.config();

// Load passport after dotenv.config() to ensure environment variables are available
const passport = require("./config/passport");
const { scheduleReportGeneration, scheduleResultsEmails } = require("./services/pdfScheduler");

// Routes
const facultyRoutes = require("./routes/facultyRoutes");
const studentRoutes = require("./routes/studentRoutes");
const electionRoutes = require("./routes/electionRoutes");
const authRoutes = require("./routes/authRoutes");
const voterRoutes = require("./routes/voterRoutes");
connectDB();

const app = express();

// CORS configuration with restricted origins
const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
const corsOptions = {
    origin: clientUrl,
    credentials: true,
    optionsSuccessStatus: 200
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware with explicit cookie configuration for cross-origin requests
// Note: For localhost with different ports, browsers treat as same-site, so 'lax' works
// For production HTTPS, use 'none' with secure: true for cross-origin support
const isProduction = process.env.NODE_ENV === 'production';
const isHttps = clientUrl.startsWith('https://');

app.use(session({
  secret: process.env.JWT_SECRET || 'fallback_secret_key',
  resave: false,
  saveUninitialized: false,
  name: 'connect.sid', // Explicit cookie name
  cookie: {
    sameSite: isProduction && isHttps ? 'none' : 'lax',
    secure: isProduction && isHttps,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    // Don't set domain for localhost, let browser handle it
    // path: '/' is default
  }
}));

// Passport middleware
app.use(passport.initialize());
app.use(passport.session());

// Route mounting
app.use("/api/faculty", facultyRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/election", electionRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/voters", voterRoutes);

// Serve PDF reports
app.use("/reports", express.static(path.join(__dirname, "reports")));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    // Start PDF auto-generation scheduler
    scheduleReportGeneration();
    console.log('PDF auto-generation scheduler started');
    // Start results email scheduler
    scheduleResultsEmails();
    console.log('Results email scheduler started');
});
