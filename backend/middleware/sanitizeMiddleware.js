const validator = require("validator");

// Fields that carry base64-encoded image payloads (data URLs / raw base64).
// These MUST NOT be HTML-escaped: validator.escape() rewrites characters that
// are part of the base64 alphabet (e.g. "/" -> "&#x2F;"), which corrupts the
// image so the face-recognition service can no longer decode it.
// They are never rendered as HTML — the backend forwards them to the Python
// service which base64-decodes them — so skipping escaping is XSS-safe.
const RAW_FIELDS = new Set(["capturedImage", "image"]);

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

    // Preserve base64 image fields verbatim (no HTML-escaping).
    if (RAW_FIELDS.has(key)) {
      result[key] = value;
      continue;
    }

    if (Array.isArray(value)) {
      result[key] = value.map(v =>
        v && typeof v === "object" ? sanitizeObject(v) : sanitizeValue(v)
      );
    } else if (value && typeof value === "object") {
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
  sanitizeMiddleware,
  sanitizeObject,
  RAW_FIELDS
};
