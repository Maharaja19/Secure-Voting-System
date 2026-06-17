/**
 * Face Encoding Encryption Service
 * Encrypts face encodings using AES-256-GCM
 */

const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64;
const TAG_LENGTH = 16; // Auth tag length
const TAG_POSITION = SALT_LENGTH + IV_LENGTH;
const ENCRYPTED_POSITION = TAG_POSITION + TAG_LENGTH;

/**
 * Get encryption key from environment
 */
const getEncryptionKey = () => {
  const key = process.env.FACE_ENCODING_ENCRYPTION_KEY;
  if (!key) {
    throw new Error('FACE_ENCODING_ENCRYPTION_KEY environment variable is required');
  }
  
  // Ensure key is exactly 32 bytes (256 bits)
  if (key.length !== KEY_LENGTH) {
    // Hash the key to get correct length
    return crypto.createHash('sha256').update(key).digest();
  }
  
  return Buffer.from(key, 'utf8');
};

/**
 * Encrypt face encoding
 * @param {Array<number>} encoding - Face encoding array (128 numbers)
 * @returns {String} Encrypted string (base64)
 */
const encryptFaceEncoding = (encoding) => {
  try {
    if (!encoding || !Array.isArray(encoding) || encoding.length !== 128) {
      throw new Error('Invalid face encoding format');
    }

    // Convert array to buffer
    const dataBuffer = Buffer.from(JSON.stringify(encoding));
    
    // Generate salt and IV
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    
    // Get encryption key
    const key = getEncryptionKey();
    
    // Create cipher
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    // Encrypt
    let encrypted = cipher.update(dataBuffer);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    
    // Get auth tag
    const tag = cipher.getAuthTag();
    
    // Combine: salt + iv + tag + encrypted
    const combined = Buffer.concat([salt, iv, tag, encrypted]);
    
    // Return as base64
    return combined.toString('base64');
    
  } catch (error) {
    console.error('Face encoding encryption error:', error);
    throw new Error('Failed to encrypt face encoding');
  }
};

/**
 * Decrypt face encoding
 * @param {String} encryptedData - Encrypted string (base64)
 * @returns {Array<number>} Decoded face encoding array
 */
const decryptFaceEncoding = (encryptedData) => {
  try {
    if (!encryptedData) {
      throw new Error('No encrypted data provided');
    }

    // Decode from base64
    const combined = Buffer.from(encryptedData, 'base64');
    
    // Extract components
    const salt = combined.slice(0, SALT_LENGTH);
    const iv = combined.slice(SALT_LENGTH, TAG_POSITION);
    const tag = combined.slice(TAG_POSITION, ENCRYPTED_POSITION);
    const encrypted = combined.slice(ENCRYPTED_POSITION);
    
    // Get encryption key
    const key = getEncryptionKey();
    
    // Create decipher
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    
    // Decrypt
    let decrypted = decipher.update(encrypted);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    
    // Parse JSON back to array
    const encoding = JSON.parse(decrypted.toString('utf8'));
    
    if (!Array.isArray(encoding) || encoding.length !== 128) {
      throw new Error('Decrypted data is not a valid face encoding');
    }
    
    return encoding;
    
  } catch (error) {
    console.error('Face encoding decryption error:', error);
    throw new Error('Failed to decrypt face encoding');
  }
};

/**
 * Check if face encoding is encrypted
 * @param {*} encoding - Face encoding data
 * @returns {Boolean} True if encrypted
 */
const isEncrypted = (encoding) => {
  if (!encoding) {
    return false;
  }
  
  // If it's a string, it's likely encrypted
  if (typeof encoding === 'string') {
    try {
      // Try to decode as base64
      const decoded = Buffer.from(encoding, 'base64');
      // Check if it matches our expected format (must have salt + iv + tag)
      return decoded.length >= SALT_LENGTH + IV_LENGTH + TAG_LENGTH;
    } catch {
      return false;
    }
  }
  
  // If it's an array, it's not encrypted
  if (Array.isArray(encoding)) {
    return false;
  }
  
  return false;
};

/**
 * Automatically encrypt/decrypt based on input type
 */
const processFaceEncoding = (encoding, encrypt = true) => {
  if (encrypt) {
    // If it's an array, encrypt it
    if (Array.isArray(encoding)) {
      return encryptFaceEncoding(encoding);
    }
    // If it's already a string, assume it's encrypted
    return encoding;
  } else {
    // If it's a string, decrypt it
    if (typeof encoding === 'string') {
      return decryptFaceEncoding(encoding);
    }
    // If it's an array, assume it's not encrypted
    return encoding;
  }
};

/**
 * Generate a random encryption key for setup
 */
const generateEncryptionKey = () => {
  return crypto.randomBytes(KEY_LENGTH).toString('hex');
};

module.exports = {
  encryptFaceEncoding,
  decryptFaceEncoding,
  isEncrypted,
  processFaceEncoding,
  generateEncryptionKey,
  ALGORITHM,
  KEY_LENGTH,
  IV_LENGTH
};
