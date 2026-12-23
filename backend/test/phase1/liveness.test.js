/**
 * H1: challenge-response liveness (single match never verifies; replay attempts).
 * H2: no distance/confidence/liveness internals in responses.
 * H3: backend authenticates to the ML service and fails closed.
 * The ML service is mocked here; its challenge logic is tested with pytest
 * (ml-service/tests/test_liveness_challenge.py).
 */
const h = require('./helpers');
h.setupTestEnv('liveness');

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const axios = require('axios');
const Voter = require('../../models/Voter');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

let app;
let election;

beforeAll(async () => {
  app = await h.connectApp();
  const c = await h.makeCommissioner('live');
  election = await h.makeElection(c.doc._id);
}, 30000);
afterAll(async () => { await h.teardown(); });
beforeEach(() => {
  _resetMemoryStore();
  jest.restoreAllMocks();
  process.env.ML_SERVICE_TOKEN = h.TEST_ML_TOKEN;
});

let frameSeed = 0;
const frames = (n = 16) => Array.from({ length: n }, () => `data:image/jpeg;base64,FRAME${frameSeed++}`);
const ML_PASS = { data: { verified: true, livenessVerified: true, faceVerified: true, reason: 'ok', distance: 0.2, confidence: 0.9 } };

const enrolledVoter = (extra = {}) =>
  h.makeVoter(election._id, { faceEncoding: h.sampleEncoding(5), faceRegistered: true, ...extra });
const challenge = (v) => request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${v.token}`);
const submit = (v, challengeId, capturedFrames) => request(app).post('/api/face/verify-with-liveness')
  .set('Authorization', `Bearer ${v.token}`).send({ challengeId, capturedFrames });
const isVerified = async (v) => (await Voter.findById(v.doc._id)).faceVerified;

describe('H1: liveness challenge-response', () => {
  test('a single-frame match never establishes verification (ML not even called)', async () => {
    const v = await enrolledVoter();
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    const res = await request(app).post('/api/face/verify').set('Authorization', `Bearer ${v.token}`).send({ capturedImage: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.requiresLiveness).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    expect(await isVerified(v)).toBe(false);
  });

  test('challenge is random, 4 steps, no immediate repeats, short-lived', async () => {
    const v = await enrolledVoter();
    const seqs = new Set();
    for (let i = 0; i < 6; i++) {
      const r = await challenge(v);
      expect(r.status).toBe(200);
      expect(r.body.sequence).toHaveLength(4);
      r.body.sequence.forEach((a, k) => {
        expect(['turn_left', 'turn_right', 'blink']).toContain(a);
        if (k) expect(a).not.toBe(r.body.sequence[k - 1]);
      });
      expect(r.body.expiresInSeconds).toBeLessThanOrEqual(120);
      seqs.add(r.body.sequence.join(','));
      _resetMemoryStore();
    }
    expect(seqs.size).toBeGreaterThan(1);
  });

  test('successful challenge: ML gets decrypted template + issued sequence + token; response has no scores', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    const res = await submit(v, ch.body.challengeId, frames());
    expect(res.status).toBe(200);
    expect(res.body.verified).toBe(true);
    ['distance', 'confidence', 'livenessDetails', 'reason'].forEach((k) => expect(res.body[k]).toBeUndefined());
    const [url, body, config] = spy.mock.calls[0];
    expect(url).toMatch(/\/verify-liveness-challenge$/);
    expect(body.storedEncoding).toEqual(h.sampleEncoding(5));
    expect(body.challenge.sequence).toEqual(ch.body.sequence);
    expect(config.headers['X-Internal-Token']).toBe(h.TEST_ML_TOKEN);
    expect(await isVerified(v)).toBe(true);
  });

  test('REPLAY: the same challenge cannot be used twice (even after success)', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(v, ch.body.challengeId, frames())).status).toBe(200);
    const again = await submit(v, ch.body.challengeId, frames());
    expect(again.status).toBe(400);
    expect(again.body.message).toMatch(/invalid, expired or already used/);
  });

  test('REPLAY: previously submitted frames are rejected under a new challenge, without calling ML', async () => {
    const v = await enrolledVoter();
    const recorded = frames();
    const ch1 = await challenge(v);
    jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(v, ch1.body.challengeId, recorded)).status).toBe(200);
    await Voter.updateOne({ _id: v.doc._id }, { $set: { faceVerified: false } });
    const ch2 = await challenge(v);
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    spy.mockClear(); // same spy instance as above: forget the first submission's call
    const res = await submit(v, ch2.body.challengeId, recorded);
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
    expect(await isVerified(v)).toBe(false);
  });

  test('REPLAY: a sequence made of one repeated frame (static photo) is rejected', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    const same = Array.from({ length: 16 }, () => 'data:image/jpeg;base64,STATICPHOTO');
    expect((await submit(v, ch.body.challengeId, same)).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  test('a failed challenge is consumed too (no retry with the same challenge)', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { verified: false, livenessVerified: false, faceVerified: true, reason: 'unexpected_action' } });
    expect((await submit(v, ch.body.challengeId, frames())).status).toBe(400);
    jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(v, ch.body.challengeId, frames())).status).toBe(400);
    expect(await isVerified(v)).toBe(false);
  });

  test.each([
    ['liveness failed', { verified: false, livenessVerified: false, faceVerified: true }],
    ['identity failed', { verified: false, livenessVerified: true, faceVerified: false }],
    ['inconsistent ML answer (verified but no liveness)', { verified: true, livenessVerified: false, faceVerified: true }]
  ])('%s -> not verified, generic message', async (_l, data) => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { ...data, distance: 0.8, reason: 'x' } });
    const res = await submit(v, ch.body.challengeId, frames());
    expect(res.status).toBe(400);
    expect(res.body.distance).toBeUndefined();
    expect(res.body.reason).toBeUndefined();
    expect(await isVerified(v)).toBe(false);
  });

  test('expired challenge is refused', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    await Voter.updateOne({ _id: v.doc._id }, { $set: { livenessChallengeExpiresAt: new Date(Date.now() - 1000) } });
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(v, ch.body.challengeId, frames())).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  test('too few / too many / oversized frames are refused before anything else', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    const spy = jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(v, ch.body.challengeId, frames(5))).status).toBe(400);
    expect((await submit(v, ch.body.challengeId, frames(41))).status).toBe(400);
    expect((await submit(v, ch.body.challengeId, ['x'.repeat(301 * 1024), ...frames(11)])).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  test('a challenge for one voter cannot be used by another', async () => {
    const a = await enrolledVoter();
    const b = await enrolledVoter();
    const ch = await challenge(a);
    jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
    expect((await submit(b, ch.body.challengeId, frames())).status).toBe(400);
  });

  test('voting with FACE_VERIFICATION_REQUIRED needs a completed liveness verification', async () => {
    const prev = process.env.FACE_VERIFICATION_REQUIRED;
    process.env.FACE_VERIFICATION_REQUIRED = 'true';
    try {
      const v = await enrolledVoter();
      const vote = () => request(app).post('/api/election/batch-vote').set('Authorization', `Bearer ${v.token}`)
        .send({ electionId: String(election._id), votes: [{ post: 'President', candidate: 'Alice' }] });
      expect((await vote()).status).toBe(403);
      const ch = await challenge(v);
      jest.spyOn(axios, 'post').mockResolvedValue(ML_PASS);
      expect((await submit(v, ch.body.challengeId, frames())).status).toBe(200);
      expect((await vote()).status).toBe(200);
    } finally {
      process.env.FACE_VERIFICATION_REQUIRED = prev;
    }
  });
});

describe('H3: backend -> ML service authentication', () => {
  test('missing ML_SERVICE_TOKEN fails closed (503) without calling the service', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    delete process.env.ML_SERVICE_TOKEN;
    const spy = jest.spyOn(axios, 'post');
    const res = await submit(v, ch.body.challengeId, frames());
    expect(res.status).toBe(503);
    expect(spy).not.toHaveBeenCalled();
    expect(await isVerified(v)).toBe(false);
  });

  test('ML service rejecting the token (401) is a 503, never forwarded as a user error', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    const err = Object.assign(new Error('401'), { response: { status: 401, data: { error: 'Unauthorized' } } });
    jest.spyOn(axios, 'post').mockRejectedValue(err);
    const res = await submit(v, ch.body.challengeId, frames());
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toMatch(/Unauthorized/);
  });

  test('ML liveness runtime not ready (503) is a 503 for the client, voter stays unverified', async () => {
    const v = await enrolledVoter();
    const ch = await challenge(v);
    const err = Object.assign(new Error('503'), { response: { status: 503, data: { reason: 'liveness_unavailable' } } });
    jest.spyOn(axios, 'post').mockRejectedValue(err);
    const res = await submit(v, ch.body.challengeId, frames());
    expect(res.status).toBe(503);
    expect(await isVerified(v)).toBe(false);
  });

  test('enrollment and commissioner encoding calls also carry the internal token', async () => {
    const fresh = await h.makeVoter(election._id);
    const spy = jest.spyOn(axios, 'post').mockResolvedValue({ data: { encoding: h.sampleEncoding(9) } });
    const res = await request(app).post('/api/face/enroll').set('Authorization', `Bearer ${fresh.token}`).send({ capturedImage: 'x' });
    expect(res.status).toBe(200);
    expect(spy.mock.calls[0][2].headers['X-Internal-Token']).toBe(h.TEST_ML_TOKEN);
  });

  test('ML error text with numbers/exception details is not forwarded to clients', async () => {
    const fresh = await h.makeVoter(election._id);
    const err = Object.assign(new Error('400'), { response: { status: 400, data: { error: 'Face recognition error: distance 0.7312 at /opt/x.py line 42' } } });
    jest.spyOn(axios, 'post').mockRejectedValue(err);
    const res = await request(app).post('/api/face/enroll').set('Authorization', `Bearer ${fresh.token}`).send({ capturedImage: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.message).not.toMatch(/0\.7312|line 42/);
  });
});
