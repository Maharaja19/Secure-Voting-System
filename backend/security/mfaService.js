const speakeasy = require('speakeasy');
const QRCode = require('qrcode');

// Generate a new TOTP secret for a faculty user
const generateMFASecret = () => {
  return speakeasy.generateSecret({
    name: 'Voting System',
    issuer: 'Secure Campus Voting System',
    length: 32
  });
};

// Generate QR code URL for Google Authenticator setup
const generateQRCode = async (secret, email) => {
  try {
    const otpauth = speakeasy.otpauthURL({
      secret: secret.base32,
      label: `${email}`,
      issuer: 'Secure Campus Voting System',
      algorithm: 'SHA1',
      digits: 6,
      period: 30
    });
    
    const qrCodeUrl = await QRCode.toDataURL(otpauth);
    return { otpauth, qrCodeUrl };
  } catch (error) {
    console.error('Error generating QR code:', error);
    throw error;
  }
};

// Verify TOTP token
const verifyTOTP = (token, secret) => {
  try {
    return speakeasy.totp.verify({
      secret: secret,
      encoding: 'base32',
      token: token,
      window: 2 // Allow tokens from 1 period before or after
    });
  } catch (error) {
    console.error('Error verifying TOTP:', error);
    return false;
  }
};

// Generate backup codes
const generateBackupCodes = () => {
  const codes = [];
  for (let i = 0; i < 10; i++) {
    // Generate 8-digit backup codes
    const code = Math.floor(10000000 + Math.random() * 90000000).toString();
    codes.push(code);
  }
  return codes;
};

// Validate backup code
const verifyBackupCode = (providedCode, storedCodes) => {
  if (!Array.isArray(storedCodes)) return false;
  const index = storedCodes.indexOf(providedCode);
  if (index !== -1) {
    // Remove the used code (one-time use)
    storedCodes.splice(index, 1);
    return true;
  }
  return false;
};

module.exports = {
  generateMFASecret,
  generateQRCode,
  verifyTOTP,
  generateBackupCodes,
  verifyBackupCode
};