const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./config/db");
const session = require("express-session");
const path = require("path");

dotenv.config();

// Load passport after dotenv.config() to ensure environment variables are available
const passport = require("./config/passport");
const { scheduleReportGeneration } = require("./services/pdfScheduler");

// Routes
const facultyRoutes = require("./routes/facultyRoutes");
const studentRoutes = require("./routes/studentRoutes");
const electionRoutes = require("./routes/electionRoutes");
const authRoutes = require("./routes/authRoutes");
const voterRoutes = require("./routes/voterRoutes");
connectDB();

const app = express();

// CORS configuration with restricted origins
const corsOptions = {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
    optionsSuccessStatus: 200
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware
app.use(session({
  secret: process.env.JWT_SECRET || 'fallback_secret_key',
  resave: false,
  saveUninitialized: false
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
});
