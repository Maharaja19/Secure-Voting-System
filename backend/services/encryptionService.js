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

const HEX_KEY_PATTERN = /^[0-9a-fA-F]{64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Key material from FACE_ENCODING_ENCRYPTION_KEY.
 *
 * The key MUST be exactly 64 hexadecimal characters (32 bytes). There is no
 * fallback: a missing, short, non-hex or otherwise malformed key throws, so
 * nothing is ever encrypted with a weak or random key.
 *
 *   primary - hex-decoded 32 bytes; used for ALL new encryption.
 *   legacy  - SHA-256 of the key string. Code before this change derived the
 *             key that way for any key whose length was not 32 characters
 *             (including 64-hex keys). It is used ONLY to decrypt existing
 *             ciphertext, and only after GCM authentication with the primary
 *             key has failed. GCM authentication guarantees a wrong key cannot
 *             produce a "successful" decryption.
 */
const getKeyMaterial = () => {
  const key = process.env.FACE_ENCODING_ENCRYPTION_KEY;
  if (!key) {
    throw new Error('FACE_ENCODING_ENCRYPTION_KEY environment variable is required');
  }
  if (!HEX_KEY_PATTERN.test(key)) {
    throw new Error('FACE_ENCODING_ENCRYPTION_KEY must be exactly 64 hexadecimal characters (32 bytes)');
  }
  return {
    primary: Buffer.from(key, 'hex'),
    legacy: crypto.createHash('sha256').update(key).digest()
  };
};

const getEncryptionKey = () => getKeyMaterial().primary;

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
    // Do not log the error object (could contain key/config details).
    console.error('Face encoding encryption failed');
    throw new Error('Failed to encrypt face encoding');
  }
};

/**
 * Parse and structurally validate stored ciphertext:
 * base64( salt[64] | iv[16] | tag[16] | data ), data non-empty.
 */
const parseCiphertext = (encryptedData) => {
  if (!encryptedData || typeof encryptedData !== 'string' || !BASE64_PATTERN.test(encryptedData)) {
    throw new Error('Malformed ciphertext');
  }
  const combined = Buffer.from(encryptedData, 'base64');
  if (combined.toString('base64') !== encryptedData || combined.length <= ENCRYPTED_POSITION) {
    throw new Error('Malformed ciphertext');
  }
  return {
    iv: combined.subarray(SALT_LENGTH, TAG_POSITION),
    tag: combined.subarray(TAG_POSITION, ENCRYPTED_POSITION),
    encrypted: combined.subarray(ENCRYPTED_POSITION)
  };
};

const decryptWithKey = ({ iv, tag, encrypted }, key) => {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
};

/**
 * Decrypt and report which key derivation was used.
 * @returns {{ encoding: number[], usedLegacyKey: boolean }}
 */
const decryptFaceEncodingWithInfo = (encryptedData) => {
  try {
    const keys = getKeyMaterial();
    const parts = parseCiphertext(encryptedData);

    let plaintext;
    let usedLegacyKey = false;
    try {
      plaintext = decryptWithKey(parts, keys.primary);
    } catch (primaryError) {
      // Only reached when GCM authentication fails under the primary key.
      plaintext = decryptWithKey(parts, keys.legacy);
      usedLegacyKey = true;
    }

    const encoding = JSON.parse(plaintext.toString('utf8'));
    if (!Array.isArray(encoding) || encoding.length !== 128 ||
        !encoding.every((n) => typeof n === 'number' && Number.isFinite(n))) {
      throw new Error('Decrypted data is not a valid face encoding');
    }
    return { encoding, usedLegacyKey };
  } catch (error) {
    // Do not log the error object: a parse error message can echo decrypted bytes.
    console.error('Face encoding decryption failed');
    throw new Error('Failed to decrypt face encoding');
  }
};

/**
 * Decrypt face encoding
 * @param {String} encryptedData - Encrypted string (base64)
 * @returns {Array<number>} Decoded face encoding array
 */
const decryptFaceEncoding = (encryptedData) => decryptFaceEncodingWithInfo(encryptedData).encoding;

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
 * Throws if the biometric encryption key is not configured.
 * Used at production startup so the service fails closed instead of failing
 * every enrollment at runtime.
 */
const assertEncryptionConfigured = () => {
  getKeyMaterial();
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
  decryptFaceEncodingWithInfo,
  isEncrypted,
  processFaceEncoding,
  generateEncryptionKey,
  assertEncryptionConfigured,
  ALGORITHM,
  KEY_LENGTH,
  IV_LENGTH
};
