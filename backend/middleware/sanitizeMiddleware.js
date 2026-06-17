const validator = require("validator");

// Fields that should NOT be sanitized (base64 image payloads)
const EXCLUDED_FIELDS = [
  'image',
  'capturedImage',
  'photo',
  'photoUrl',
  'faceEncoding'
];

// Check if a field should be excluded from sanitization
const shouldExcludeField = (key) => {
  return EXCLUDED_FIELDS.includes(key);
};

// Check if a string is a base64 image payload
const isBase64Image = (value) => {
  if (typeof value !== "string") return false;
  // Check for data URL pattern: data:image/...;base64,...
  return value.startsWith('data:image/') && value.includes('base64,');
};

// Sanitize a single value (SAFE for user input ONLY)
const sanitizeValue = (value) => {
  if (typeof value === "string") {
    // Don't sanitize base64 image payloads
    if (isBase64Image(value)) {
      return value;
    }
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

    // Skip sanitization for excluded fields
    if (shouldExcludeField(key)) {
      result[key] = value;
      continue;
    }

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

const shouldSkipQuerySanitization = (req) => {
  const requestPath = req.originalUrl || req.path || '';
  return requestPath.includes('/api/auth/google/callback');
};

const sanitizeMiddleware = (req, res, next) => {
  try {
    // Apply sanitization to all requests, excluding base64 image fields
    if (req.body) req.body = sanitizeObject(req.body);
    if (req.query && !shouldSkipQuerySanitization(req)) req.query = sanitizeObject(req.query);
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