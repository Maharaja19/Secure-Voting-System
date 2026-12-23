/**
 * Phase 1 security regression test helpers.
 *
 * Requires a disposable MongoDB REPLICA SET (transactions). Default:
 *   mongodb://127.0.0.1:27999/?replicaSet=rs0
 * Override with PHASE1_MONGO_URI (must point at localhost). Every test file
 * uses its own uniquely named database and drops only that database.
 *
 * Callers must jest.mock('../../utils/emailService') themselves (jest.mock is
 * hoisted per test file).
 */

const crypto = require('crypto');

const BASE_URI = process.env.PHASE1_MONGO_URI || 'mongodb://127.0.0.1:27999/?replicaSet=rs0';
const STANDALONE_URI = process.env.PHASE1_STANDALONE_URI || 'mongodb://127.0.0.1:27998/';

// 64 hex chars = 32 bytes (the only accepted key format)
const TEST_KEY = '3f'.repeat(32);
const TEST_ML_TOKEN = 'phase1-ml-internal-token-' + 't'.repeat(32);

const buildUri = (base, dbName) => {
  const url = new URL(base);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error(`Refusing to run Phase 1 tests against non-local MongoDB host ${url.hostname}`);
  }
  url.pathname = `/${dbName}`;
  return url.toString();
};

/**
 * Must be called BEFORE requiring server.js or any model.
 * Values set here take precedence over backend/.env (dotenv does not override).
 */
const setupTestEnv = (label, { base = BASE_URI } = {}) => {
  const dbName = `svp_phase1_test_${label}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  process.env.NODE_ENV = 'test';
  process.env.MONGO_URI = buildUri(base, dbName);
  process.env.JWT_SECRET = 'phase1-test-jwt-secret-' + 'j'.repeat(40);
  process.env.SESSION_SECRET = 'phase1-test-session-secret-' + 's'.repeat(40);
  process.env.FACE_ENCODING_ENCRYPTION_KEY = TEST_KEY;
  process.env.CLIENT_URL = 'https://app.example.test';
  process.env.CORS_ALLOWED_ORIGINS = '';
  process.env.FACE_VERIFICATION_REQUIRED = 'false';
  process.env.FACE_RECOGNITION_API_URL = 'http://127.0.0.1:59999';
  process.env.REDIS_ENABLED = 'false';
  process.env.MONGOOSE_DEBUG = 'false';
  process.env.ML_SERVICE_TOKEN = TEST_ML_TOKEN;
  process.env.COMMISSIONER_EMAIL_ALLOWLIST = 'allowed-commissioner@example.test';
  return dbName;
};

const connectApp = async () => {
  const mongoose = require('mongoose');
  const app = require('../../server');
  await mongoose.connection.asPromise();
  const models = [
    require('../../models/Voter'),
    require('../../models/Election'),
    require('../../models/ElectionCommissioner'),
    require('../../models/Vote'),
    require('../../models/VoterParticipation'),
    require('../../models/AnonymousBallot'),
    require('../../models/RevokedToken'),
    require('../../models/LoginChallenge'),
    require('../../models/LoginAttemptCounter')
  ];
  await Promise.all(models.map((m) => m.init()));
  return app;
};

const teardown = async () => {
  const mongoose = require('mongoose');
  const name = mongoose.connection.db && mongoose.connection.db.databaseName;
  if (name && name.startsWith('svp_phase1_test_')) {
    await mongoose.connection.db.dropDatabase();
  }
  await mongoose.disconnect();
};

const sampleEncoding = (seed = 1) =>
  Array.from({ length: 128 }, (_, i) => Number((Math.sin(i * 0.37 + seed) * 0.2).toFixed(8)));

const makeCommissioner = async (tag = crypto.randomBytes(3).toString('hex')) => {
  const ElectionCommissioner = require('../../models/ElectionCommissioner');
  const { generateToken } = require('../../config/jwt');
  const c = await ElectionCommissioner.create({
    name: `Commissioner ${tag}`,
    email: `commissioner-${tag}@example.test`,
    authMethod: 'google'
  });
  return { doc: c, token: generateToken(c._id, 'commissioner') };
};

const makeElection = async (commissionerId, overrides = {}) => {
  const Election = require('../../models/Election');
  const now = Date.now();
  return Election.create({
    name: 'Phase 1 Test Election',
    posts: [
      { postName: 'President', candidates: [{ name: 'Alice' }, { name: 'Bob' }] },
      { postName: 'Secretary', candidates: [{ name: 'Carol' }, { name: 'Dan' }] }
    ],
    referralCode: 'P1' + crypto.randomBytes(4).toString('hex').toUpperCase(),
    allowedDomain: 'example.test',
    startTime: new Date(now - 60 * 60 * 1000),
    endTime: new Date(now + 60 * 60 * 1000),
    resultTime: new Date(now + 2 * 60 * 60 * 1000),
    createdBy: commissionerId,
    ...overrides
  });
};

const KNOWN_OTP = '482913';

const makeVoter = async (electionId, overrides = {}) => {
  const Voter = require('../../models/Voter');
  const bcrypt = require('bcryptjs');
  const { generateToken } = require('../../config/jwt');
  const tag = crypto.randomBytes(4).toString('hex');
  const v = await Voter.create({
    name: `Voter ${tag}`,
    email: `voter-${tag}@example.test`,
    rollNumber: `R-${tag}`,
    otp: await bcrypt.hash(KNOWN_OTP, 4),
    otpExpiry: new Date(Date.now() + 10 * 60 * 1000),
    electionId,
    ...overrides
  });
  // A voter session token exists only after OTP verification (OTP-first).
  return {
    doc: v,
    token: generateToken(v._id, 'voter', { electionId: String(electionId), otpVerified: true, viewOnly: false })
  };
};

/** Capture everything written to console.* while fn runs. */
const captureConsole = async (fn) => {
  const lines = [];
  const methods = ['log', 'info', 'warn', 'error', 'debug'];
  const originals = {};
  methods.forEach((m) => {
    originals[m] = console[m];
    console[m] = (...args) => {
      lines.push(args.map((a) => (typeof a === 'string' ? a : (() => {
        try { return JSON.stringify(a); } catch { return String(a); }
      })())).join(' '));
    };
  });
  try {
    await fn();
  } finally {
    methods.forEach((m) => { console[m] = originals[m]; });
  }
  return lines.join('\n');
};

/** Run the real OTP-first flow: login -> (captured e-mailed OTP) -> verify. */
const loginViaOtp = async (app, email, referralCode) => {
  const request = require('supertest');
  const { sendOTPEmail } = require('../../utils/emailService');
  let sentOtp = null;
  sendOTPEmail.mockImplementation(async (to, otp) => { sentOtp = otp; return true; });
  const login = await request(app).post('/api/voter/login').send({ email, referralCode });
  await new Promise((r) => setImmediate(r)); // e-mail is sent asynchronously
  await new Promise((r) => setTimeout(r, 20));
  return { login, challengeId: login.body.challengeId, otp: sentOtp };
};

module.exports = {
  BASE_URI,
  TEST_ML_TOKEN,
  loginViaOtp,
  STANDALONE_URI,
  TEST_KEY,
  KNOWN_OTP,
  buildUri,
  setupTestEnv,
  connectApp,
  teardown,
  sampleEncoding,
  makeCommissioner,
  makeElection,
  makeVoter,
  captureConsole
};
