/**
 * Account Lockout Middleware
 * Locks accounts after 5 failed login attempts for 15 minutes
 */

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 15;

/**
 * Check if account is locked
 */
const isAccountLocked = (user) => {
  if (!user.accountLocked) {
    return false;
  }

  // Check if lockout has expired
  if (user.accountLockedUntil && user.accountLockedUntil < new Date()) {
    // Lockout expired, unlock the account
    user.accountLocked = false;
    user.accountLockedUntil = null;
    user.failedLoginAttempts = 0;
    user.save();
    return false;
  }

  return true;
};

/**
 * Record failed login attempt
 */
const recordFailedAttempt = async (user) => {
  user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
  user.lastFailedLogin = new Date();

  // Lock account if max attempts reached
  if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
    user.accountLocked = true;
    user.accountLockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000);
    
    console.error(`Account locked for user ${user._id}: ${user.failedLoginAttempts} failed attempts`);
  }

  await user.save();
};

/**
 * Reset failed login attempts on successful login
 */
const resetFailedAttempts = async (user) => {
  if (user.failedLoginAttempts > 0 || user.accountLocked) {
    user.failedLoginAttempts = 0;
    user.accountLocked = false;
    user.accountLockedUntil = null;
    await user.save();
    
    console.log(`Failed attempts reset for user ${user._id}`);
  }
};

/**
 * Account lockout middleware for login endpoints
 */
const checkAccountLockout = async (req, res, next) => {
  try {
    const { email, rollNumber } = req.body;
    const identifier = email || rollNumber;

    if (!identifier) {
      return next(); // No identifier provided, skip check
    }

    // Determine model based on endpoint
    const isCommissionerRoute = req.path.includes('/commissioner');
    const Model = isCommissionerRoute ? require('../models/ElectionCommissioner') : require('../models/Voter');

    // Find user with lockout fields
    const user = await Model.findOne(
      isCommissionerRoute ? { email: identifier } : { $or: [{ email: identifier }, { rollNumber: identifier }] }
    ).select('+accountLocked +accountLockedUntil +failedLoginAttempts');

    if (!user) {
      return next(); // User doesn't exist, skip check
    }

    // Check if account is locked
    if (isAccountLocked(user)) {
      const remainingTime = Math.ceil((user.accountLockedUntil - new Date()) / 60000); // minutes
      
      return res.status(423).json({
        message: `Account locked due to multiple failed login attempts. Please try again in ${remainingTime} minutes.`,
        accountLocked: true,
        lockedUntil: user.accountLockedUntil,
        remainingMinutes: remainingTime
      });
    }

    // Attach user to request for use in subsequent middleware
    req.userForLockout = user;
    next();

  } catch (error) {
    console.error('Account lockout check error:', error);
    next(); // Continue on error to avoid breaking login flow
  }
};

/**
 * Middleware to handle failed login attempts
 */
const handleFailedLogin = async (req, res, next) => {
  try {
    if (req.userForLockout) {
      await recordFailedAttempt(req.userForLockout);
    }
    next();
  } catch (error) {
    console.error('Failed login recording error:', error);
    next();
  }
};

/**
 * Middleware to reset failed attempts on successful login
 */
const handleSuccessfulLogin = async (req, res, next) => {
  try {
    if (req.userForLockout) {
      await resetFailedAttempts(req.userForLockout);
    }
    next();
  } catch (error) {
    console.error('Successful login handling error:', error);
    next();
  }
};

module.exports = {
  checkAccountLockout,
  handleFailedLogin,
  handleSuccessfulLogin,
  isAccountLocked,
  recordFailedAttempt,
  resetFailedAttempts,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_DURATION_MINUTES
};
