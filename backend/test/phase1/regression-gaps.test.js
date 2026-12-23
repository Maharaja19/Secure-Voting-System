/**
 * Coverage gaps found in the session-5 audit:
 *   - OTP login challenge expiry (single use is covered in authz-otp.test.js).
 *   - Migration-script safety in DRY-RUN / refusal paths only. This file never
 *     passes --apply.
 */
const h = require('./helpers');
h.setupTestEnv('gaps');
jest.setTimeout(60000); // migration checks spawn child Node processes

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const crypto = require('crypto');
const path = require('path');
const { spawnSync } = require('child_process');
const request = require('supertest');
const mongoose = require('mongoose');
const LoginChallenge = require('../../models/LoginChallenge');
const Vote = require('../../models/Vote');
const VoterParticipation = require('../../models/VoterParticipation');
const AnonymousBallot = require('../../models/AnonymousBallot');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

const ENCRYPT_SCRIPT = path.resolve(__dirname, '../../scripts/migrateEncryptFaceEmbeddings.js');
const VOTES_SCRIPT = path.resolve(__dirname, '../../scripts/migrateLegacyVotes.js');

let app;
let commissioner;
let election;

beforeAll(async () => {
  app = await h.connectApp();
  commissioner = await h.makeCommissioner('gaps');
  election = await h.makeElection(commissioner.doc._id);
}, 30000);

afterAll(async () => {
  await h.teardown();
});

beforeEach(() => {
  _resetMemoryStore();
});

const raw = () => mongoose.connection.db.collection('voters');

/** Child env: never inherits a migration URI, never carries --apply. */
const childEnv = (extra = {}) => ({ ...process.env, MIGRATION_MONGO_URI: '', ...extra });

const run = (script, args, env) => {
  expect(args).not.toContain('--apply');
  return spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf8', timeout: 60000 });
};

/* ------------------------------------------------------------------ */
describe('OTP login challenge expiry', () => {
  const verify = (challengeId, otp) => request(app).post('/api/voter/verify-otp').send({ challengeId, otp });

  test('an expired challenge refuses even the correct code, with the generic message and no token', async () => {
    const v = await h.makeVoter(election._id);
    const { challengeId, otp } = await h.loginViaOtp(app, v.doc.email, election.referralCode);
    expect(otp).toMatch(/^\d{6}$/);

    const challengeHash = crypto.createHash('sha256').update(challengeId).digest('hex');
    const upd = await LoginChallenge.updateOne({ challengeHash }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(upd.matchedCount).toBe(1);

    const wrongCode = await verify(challengeId, otp === '000000' ? '111111' : '000000');
    const expired = await verify(challengeId, otp);
    expect(expired.status).toBe(400);
    expect(expired.body.token).toBeUndefined();
    expect(expired.body.message).toBe(wrongCode.body.message); // indistinguishable from a wrong code
  });
});

/* ------------------------------------------------------------------ */
describe('migration scripts: dry-run and refusal paths (no --apply)', () => {
  test('face-embedding migration: dry run reports but writes nothing and prints no embedding values', async () => {
    const { doc } = await h.makeVoter(election._id);
    const e = h.sampleEncoding(21);
    await raw().updateOne({ _id: doc._id }, { $set: { faceEmbedding: e } });
    const before = await raw().findOne({ _id: doc._id });

    const dry = run(ENCRYPT_SCRIPT, ['--uri', process.env.MONGO_URI], childEnv({ FACE_ENCODING_ENCRYPTION_KEY: h.TEST_KEY }));
    expect(dry.status).toBe(0);
    expect(dry.stdout).toMatch(/\(dry run\)/);
    expect(dry.stdout + dry.stderr).not.toContain(String(e[1]));
    expect(dry.stdout + dry.stderr).not.toContain(h.TEST_KEY);

    const after = await raw().findOne({ _id: doc._id });
    expect(after.faceEmbedding).toEqual(before.faceEmbedding);
    expect(after.faceEncodingEncrypted).toEqual(before.faceEncodingEncrypted);
  });

  test('face-embedding migration refuses to run without an explicit --uri (never falls back to MONGO_URI)', () => {
    const res = run(ENCRYPT_SCRIPT, [], childEnv({ FACE_ENCODING_ENCRYPTION_KEY: h.TEST_KEY }));
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/--uri/);
  });

  test('face-embedding migration refuses missing, short and non-hex keys before touching data', async () => {
    const { doc } = await h.makeVoter(election._id);
    const e = h.sampleEncoding(22);
    await raw().updateOne({ _id: doc._id }, { $set: { faceEmbedding: e } });

    for (const key of ['', 'short-key', 'z'.repeat(64), '3f'.repeat(16)]) {
      const res = run(ENCRYPT_SCRIPT, ['--uri', process.env.MONGO_URI], childEnv({ FACE_ENCODING_ENCRYPTION_KEY: key }));
      expect(res.status).not.toBe(0);
      if (key) expect(res.stdout + res.stderr).not.toContain(key);
    }
    expect((await raw().findOne({ _id: doc._id })).faceEmbedding).toEqual(e);
  });

  test('legacy-vote migration refuses to run without an explicit --uri', () => {
    const res = run(VOTES_SCRIPT, [], childEnv());
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/--uri/);
  });

  test('legacy-vote migration dry run leaves legacy records untouched and creates no ballots', async () => {
    const voters = await Promise.all([1, 2].map(() => h.makeVoter(election._id)));
    await Vote.collection.insertMany(voters.map((v) => ({
      voterId: v.doc._id, electionId: election._id, post: 'President', candidate: 'Alice', createdAt: new Date()
    })));
    const ballotsBefore = await AnonymousBallot.countDocuments({});
    const partsBefore = await VoterParticipation.countDocuments({});

    const dry = run(VOTES_SCRIPT, ['--uri', process.env.MONGO_URI], childEnv());
    expect(dry.status).toBe(0);
    expect(dry.stdout).toMatch(/Dry run only/);
    for (const v of voters) expect(dry.stdout + dry.stderr).not.toContain(String(v.doc._id));

    expect(await Vote.countDocuments({ electionId: election._id })).toBe(2);
    expect(await AnonymousBallot.countDocuments({})).toBe(ballotsBefore);
    expect(await VoterParticipation.countDocuments({})).toBe(partsBefore);
  });

  test('legacy-vote migration refuses a standalone (non-transactional) target', () => {
    const dbName = `svp_phase1_test_gaps_standalone_${Date.now()}`;
    const res = run(VOTES_SCRIPT, ['--uri', h.buildUri(h.STANDALONE_URI, dbName)], childEnv());
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/replica set is required/);
  });

  test('neither script reads MONGO_URI from the environment', () => {
    const fs = require('fs');
    for (const script of [ENCRYPT_SCRIPT, VOTES_SCRIPT]) {
      const src = fs.readFileSync(script, 'utf8');
      expect(src).not.toMatch(/process\.env\.MONGO_URI/);
      expect(src).not.toMatch(/require\(['"]dotenv['"]\)/);
    }
  });
});
