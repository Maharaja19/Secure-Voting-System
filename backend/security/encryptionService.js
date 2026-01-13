const crypto = require('crypto');
const { promisify } = require('util');

// Use environment variable for encryption key, or generate one if not provided
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.randomBytes(32);
const IV_LENGTH = 16; // For AES, this is always 16

// Convert string key to buffer if needed
const encryptionKeyBuffer = Buffer.isBuffer(ENCRYPTION_KEY) 
  ? ENCRYPTION_KEY 
  : Buffer.from(ENCRYPTION_KEY, 'hex');

// Encryption function
const encrypt = (text) => {
  try {
    // Generate a random IV for each encryption
    const iv = crypto.randomBytes(IV_LENGTH);
    
    // Create cipher with AES-256-GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKeyBuffer, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // Get authentication tag for GCM
    const tag = cipher.getAuthTag();
    
    // Combine IV, tag, and encrypted data
    return iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted;
  } catch (error) {
    console.error('Encryption error:', error);
    throw error;
  }
};

// Decryption function
const decrypt = (encryptedText) => {
  try {
    // Split the encrypted text to get IV, tag, and encrypted data
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted text format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    // Create decipher with AES-256-GCM
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKeyBuffer, iv);
    decipher.setAuthTag(tag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    throw error;
  }
};

// Encrypt multiple fields in an object
const encryptFields = (obj, fieldsToEncrypt) => {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }
  
  const result = { ...obj };
  
  fieldsToEncrypt.forEach(field => {
    if (result[field] && typeof result[field] === 'string') {
      result[field] = encrypt(result[field]);
    }
  });
  
  return result;
};

// Decrypt multiple fields in an object
const decryptFields = (obj, fieldsToDecrypt) => {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }
  
  const result = { ...obj };
  
  fieldsToDecrypt.forEach(field => {
    if (result[field] && typeof result[field] === 'string' && result[field].includes(':')) {
      try {
        result[field] = decrypt(result[field]);
      } catch (error) {
        // If decryption fails, leave the field as-is (could be already decrypted)
        console.warn(`Failed to decrypt field ${field}:`, error.message);
      }
    }
  });
  
  return result;
};

// Utility function to check if a string is likely encrypted
const isEncrypted = (str) => {
  if (typeof str !== 'string') return false;
  const parts = str.split(':');
  return parts.length === 3; // IV:TAG:DATA format
};

// Predefined fields that should be encrypted
const SENSITIVE_FIELDS = {
  email: 'email',
  phone: 'phone',
  rollNumber: 'rollNumber',
  name: 'name', // In some contexts, names might be sensitive
  address: 'address',
  ssn: 'ssn',
  dob: 'dob'
};

// Function to encrypt sensitive fields in a document before saving
const encryptSensitiveFields = (document, additionalFields = []) => {
  const fieldsToEncrypt = [...Object.values(SENSITIVE_FIELDS), ...additionalFields];
  return encryptFields(document, fieldsToEncrypt);
};

// Function to decrypt sensitive fields in a document before returning to client
const decryptSensitiveFields = (document, additionalFields = []) => {
  const fieldsToDecrypt = [...Object.values(SENSITIVE_FIELDS), ...additionalFields];
  return decryptFields(document, fieldsToDecrypt);
};

// Hash function for fields that should not be reversible (like passwords, OTPs)
const hashField = (text, saltRounds = 12) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(text, salt, 10000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
};

// Verify hash
const verifyHash = (text, hashedText) => {
  const [salt, hash] = hashedText.split(':');
  const newHash = crypto.pbkdf2Sync(text, salt, 10000, 64, 'sha512').toString('hex');
  return newHash === hash;
};

module.exports = {
  encrypt,
  decrypt,
  encryptFields,
  decryptFields,
  isEncrypted,
  SENSITIVE_FIELDS,
  encryptSensitiveFields,
  decryptSensitiveFields,
  hashField,
  verifyHash
};