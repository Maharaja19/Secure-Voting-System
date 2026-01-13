const validator = require("validator");

// Sanitize a single value (SAFE for user input ONLY)
const sanitizeValue = (value) => {
  if (typeof value === "string") {
    value = value.replace(/\0/g, "").trim();
    return validator.escape(value);
  }
  return value;
};

// Sanitize object recursively
const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== "object") return obj;

  const result = Array.isArray(obj) ? [] : {};

  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;

    const value = obj[key];

    if (Array.isArray(value)) {
      result[key] = value.map(v =>
        typeof v === "object" ? sanitizeObject(v) : sanitizeValue(v)
      );
    } else if (typeof value === "object") {
      result[key] = sanitizeObject(value);
    } else {
      result[key] = sanitizeValue(value);
    }
  }

  return result;
};

// 🚨 MAIN FIX: BYPASS SANITIZATION FOR OAUTH
const sanitizeMiddleware = (req, res, next) => {
  try {
    // 🔥 DO NOT TOUCH GOOGLE OAUTH
    if (
      req.path.startsWith("/api/auth/google")
    ) {
      return next();
    }

    if (req.body) req.body = sanitizeObject(req.body);
    if (req.query) req.query = sanitizeObject(req.query);
    if (req.params) req.params = sanitizeObject(req.params);

    next();
  } catch (err) {
    console.error("Sanitization error:", err);
    next();
  }
};

module.exports = {
  sanitizeMiddleware
};