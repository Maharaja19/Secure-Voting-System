/**
 * Voter OTP-first authentication (Phase 1, findings C1/H5).
 *
 *   createLoginChallenge  — called by POST /api/voter/login for EVERY request.
 *                           Registered or not, the same work is done (lookups,
 *                           one bcrypt hash, one insert) and the same response
 *                           is returned; the OTP is e-mailed only to eligible
 *                           voters, asynchronously, by the caller.
 *   verifyLoginChallenge  — called by POST /api/voter/verify-otp. The ONLY path
 *                           to a voter JWT.
 *
 * Brute-force protection (DB-backed, atomic, no Redis): every comparison first
 * reserves an attempt on the per-account counter (SHA-256 of email|code). After
 * MAX_FAILED_ATTEMPTS the account is locked for LOCKOUT_DURATION_MINUTES. Decoy
 * challenges are counted exactly like real ones, so lockout behaviour does not
 * reveal registration. A successful verification resets the counter and
 * consumes the challenge (single use).
 *
 * Nothing here logs OTPs, hashes, challenge ids or e-mail addresses.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Election = require('../models/Election');
const Voter = require('../models/Voter');
const LoginChallenge = require('../models/LoginChallenge');
const LoginAttemptCounter = require('../models/LoginAttemptCounter');
const generateOtp = require('../utils/otpGenerator');
const { MAX_FAILED_ATTEMPTS, LOCKOUT_DURATION_MINUTES } = require('../middleware/accountLockout');

const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const WINDOW_MS = LOCKOUT_DURATION_MINUTES * 60 * 1000;
const OTP_FORMAT = /^\d{6}$/;
const CHALLENGE_FORMAT = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

const INVALID = {
  ok: false,
  status: 400,
  body: { message: 'Invalid or expired verification code. Please check the code or request a new one.' }
};
const LOCKED = {
  ok: false,
  status: 429,
  body: {
    message: `Too many incorrect attempts. Please wait ${LOCKOUT_DURATION_MINUTES} minutes and request a new code.`,
    otpLocked: true
  }
};

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const accountKeyFor = (email, referralCode) =>
  sha256(`${String(email).trim().toLowerCase()}|${String(referralCode).trim()}`);

/**
 * Create a challenge for a login request.
 * @returns {Promise<{challengeId: string, expiresInSeconds: number,
 *   delivery: null | {email, otp, voterName, electionName}}>}
 *   `delivery` is set only for eligible voters; the caller sends the e-mail.
 */
const createLoginChallenge = async ({ email, referralCode }) => {
  // Non-string input (e.g. {"$ne": null}) can never match: treated as a decoy.
  const validInput = typeof email === 'string' && typeof referralCode === 'string';
  const safeEmail = validInput ? email.trim().toLowerCase() : '';
  const safeCode = validInput ? referralCode.trim() : '';

  const election = validInput
    ? await Election.findOne({ referralCode: safeCode }).select('_id name allowedDomain')
    : null;
  // Always perform the voter lookup so both paths do the same work.
  const voter = await Voter.findOne({ email: safeEmail, electionId: election ? election._id : null })
    .select('_id name email electionId');

  const domain = safeEmail.split('@')[1];
  const eligible = Boolean(validInput && election && voter && domain === election.allowedDomain);

  // One CSPRNG OTP + one bcrypt hash on every path. For decoys the OTP is
  // discarded, so the stored hash matches a value nobody knows.
  const { otp, hashedOtp } = await generateOtp();
  const challengeId = crypto.randomBytes(32).toString('base64url');

  await LoginChallenge.create({
    challengeHash: sha256(challengeId),
    accountKey: accountKeyFor(safeEmail, safeCode),
    voterId: eligible ? voter._id : null,
    electionId: eligible ? election._id : null,
    otpHash: hashedOtp,
    expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS)
  });

  return {
    challengeId,
    expiresInSeconds: CHALLENGE_TTL_MS / 1000,
    delivery: eligible
      ? { email: voter.email, otp, voterName: voter.name, electionName: election.name }
      : null
  };
};

/**
 * Atomically reserve one attempt on the account counter.
 * @returns {Promise<object|null>} updated counter, or null if locked.
 */
const reserveAttempt = async (accountKey, now) => {
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  const lockUntil = new Date(now.getTime() + WINDOW_MS);
  const freshWindow = {
    $or: [
      {
        $and: [
          { $ne: [{ $ifNull: ['$lockedUntil', null] }, null] },
          { $lte: ['$lockedUntil', now] }
        ]
      },
      {
        $and: [
          { $eq: [{ $ifNull: ['$lockedUntil', null] }, null] },
          { $ne: [{ $ifNull: ['$lastFailureAt', null] }, null] },
          { $lt: ['$lastFailureAt', windowStart] }
        ]
      }
    ]
  };
  try {
    return await LoginAttemptCounter.findOneAndUpdate(
      {
        accountKey,
        $or: [{ lockedUntil: null }, { lockedUntil: { $exists: false } }, { lockedUntil: { $lte: now } }]
      },
      [
        { $set: { failures: { $cond: [freshWindow, 1, { $add: [{ $ifNull: ['$failures', 0] }, 1] }] } } },
        {
          $set: {
            lockedUntil: { $cond: [{ $gte: ['$failures', MAX_FAILED_ATTEMPTS] }, lockUntil, null] },
            lastFailureAt: now,
            expiresAt: new Date(now.getTime() + 2 * WINDOW_MS)
          }
        }
      ],
      { upsert: true, new: true }
    );
  } catch (error) {
    // Locked document exists: the filter did not match and the upsert hit the
    // unique accountKey index.
    if (error && error.code === 11000) return null;
    throw error;
  }
};

/**
 * Verify an OTP against a challenge.
 * @returns {Promise<{ok: true, voterId, electionId} | {ok: false, status, body}>}
 */
const verifyLoginChallenge = async ({ challengeId, otp }) => {
  if (typeof challengeId !== 'string' || !CHALLENGE_FORMAT.test(challengeId)) return INVALID;
  if (typeof otp !== 'string' && typeof otp !== 'number') return INVALID;
  const otpString = String(otp).trim();
  if (!OTP_FORMAT.test(otpString)) return INVALID;

  const now = new Date();
  const challenge = await LoginChallenge.findOne({
    challengeHash: sha256(challengeId),
    consumedAt: null,
    expiresAt: { $gt: now }
  });
  if (!challenge) return INVALID;

  // Reserve BEFORE comparing: bounds concurrent guessing.
  const counter = await reserveAttempt(challenge.accountKey, now);
  if (!counter) return LOCKED;

  const matches = await bcrypt.compare(otpString, challenge.otpHash);
  if (!matches || !challenge.voterId) {
    return counter.lockedUntil ? LOCKED : INVALID;
  }

  // Single use: consume atomically (a concurrent request may have won).
  const consumed = await LoginChallenge.findOneAndUpdate(
    { _id: challenge._id, consumedAt: null },
    { $set: { consumedAt: now } }
  );
  if (!consumed) return INVALID;

  await LoginAttemptCounter.deleteOne({ accountKey: challenge.accountKey });
  return { ok: true, voterId: challenge.voterId, electionId: challenge.electionId };
};

module.exports = {
  createLoginChallenge,
  verifyLoginChallenge,
  accountKeyFor
};
