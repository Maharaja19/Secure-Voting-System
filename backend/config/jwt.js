const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");

dotenv.config();

// ❗ Fail fast if JWT_SECRET is not defined
if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET not defined in environment variables");
}

const JWT_SECRET = process.env.JWT_SECRET;

// Generate JWT
const generateToken = (userId, role) => {
    return jwt.sign(
        { userId, role },
        JWT_SECRET,
        { expiresIn: "1d" }
    );
};

// Verify JWT
const verifyToken = (token) => {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch (error) {
        return null;
    }
};

module.exports = { generateToken, verifyToken };
