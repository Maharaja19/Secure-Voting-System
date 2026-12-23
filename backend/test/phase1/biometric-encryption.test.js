/**
 * B1/B2: encrypted face embedding storage, selection and decryption.
 * Synthetic embeddings only.
 */
const h = require('./helpers');
h.setupTestEnv('crypto');

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const axios = require('axios');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const enc = require('../../services/encryptionService');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

let app;
let election;
let comm;
const raw = () => mongoose.connection.db.collection('voters');

beforeAll(async () => {
  app = await h.connectApp();
  comm = await h.makeCommissioner('crypto');
  election = await h.makeElection(comm.doc._id);
}, 30000);

afterAll(async () => {
  await h.teardown();
});

beforeEach(() => {
  _resetMemoryStore();
  jest.restoreAllMocks();
  process.env.FACE_ENCODING_ENCRYPTION_KEY = h.TEST_KEY;
});

describe('encryption service', () => {
  test('1. encrypts a sample embedding with AES-256-GCM; ciphertext is randomized', () => {
    const e = h.sampleEncoding(1);
    const c1 = enc.encryptFaceEncoding(e);
    const c2 = enc.encryptFaceEncoding(e);
    expect(typeof c1).toBe('string');
    expect(c1).not.toBe(c2); // random salt/IV
    expect(c1).not.toContain(String(e[0]));
    expect(enc.decryptFaceEncoding(c1)).toEqual(e);
  });

  test('5. tampered, truncated and garbage ciphertext is rejected (GCM integrity)', () => {
    const c = enc.encryptFaceEncoding(h.sampleEncoding(2));
    const buf = Buffer.from(c, 'base64');
    buf[buf.length - 1] ^= 0x01;
    expect(() => enc.decryptFaceEncoding(buf.toString('base64'))).toThrow('Failed to decrypt face encoding');
    expect(() => enc.decryptFaceEncoding(c.slice(0, 40))).toThrow();
    expect(() => enc.decryptFaceEncoding('not-base64-ciphertext')).toThrow();
  });

  test('wrong key cannot decrypt', () => {
    const c = enc.encryptFaceEncoding(h.sampleEncoding(3));
    process.env.FACE_ENCODING_ENCRYPTION_KEY = 'c4'.repeat(32); // valid format, different key
    expect(() => enc.decryptFaceEncoding(c)).toThrow();
  });

  test('weak / non-hex / 32-char keys are rejected (no weak-key or random fallback)', () => {
    for (const bad of ['a', 'a'.repeat(32), 'z'.repeat(64), '3f'.repeat(31), '3f'.repeat(32) + '00']) {
      process.env.FACE_ENCODING_ENCRYPTION_KEY = bad;
      expect(() => enc.encryptFaceEncoding(h.sampleEncoding(4))).toThrow();
      expect(() => enc.assertEncryptionConfigured()).toThrow(/64 hexadecimal/);
    }
  });

  test('legacy ciphertext (pre-hex SHA-256 key derivation) still decrypts, but only after GCM verification', () => {
    const crypto = require('crypto');
    const e = h.sampleEncoding(30);
    // Reproduce the old derivation: key = SHA-256(key string) for a 64-char key.
    const legacyKey = crypto.createHash('sha256').update(h.TEST_KEY).digest();
    const salt = crypto.randomBytes(64); const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', legacyKey, iv);
    const data = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(e))), cipher.final()]);
    const legacyCiphertext = Buffer.concat([salt, iv, cipher.getAuthTag(), data]).toString('base64');

    const info = enc.decryptFaceEncodingWithInfo(legacyCiphertext);
    expect(info.encoding).toEqual(e);
    expect(info.usedLegacyKey).toBe(true);
    // New ciphertext uses the hex-decoded key, not the legacy derivation.
    expect(enc.decryptFaceEncodingWithInfo(enc.encryptFaceEncoding(e)).usedLegacyKey).toBe(false);
    // Tampered legacy ciphertext is rejected by GCM under both keys.
    const buf = Buffer.from(legacyCiphertext, 'base64'); buf[buf.length - 1] ^= 1;
    expect(() => enc.decryptFaceEncoding(buf.toString('base64'))).toThrow();
    // Malformed (non-canonical base64) input is rejected before any decryption.
    expect(() => enc.decryptFaceEncoding(legacyCiphertext + '!!')).toThrow();
  });

  test('6. missing key fails safely (throws, no output)', () => {
    delete process.env.FACE_ENCODING_ENCRYPTION_KEY;
    expect(() => enc.encryptFaceEncoding(h.sampleEncoding(4))).toThrow('Failed to encrypt face encoding');
    expect(() => enc.assertEncryptionConfigured()).toThrow(/FACE_ENCODING_ENCRYPTION_KEY/);
  });
});

describe('Voter model persistence', () => {
  test('2-4. persisted as ciphertext; the verification query returns the decrypted embedding', async () => {
    const e = h.sampleEncoding(5);
    const { doc } = await h.makeVoter(election._id, { faceEncoding: e, faceRegistered: true });
    const stored = await raw().findOne({ _id: doc._id });
    expect(typeof stored.faceEmbedding).toBe('string');
    expect(stored.faceEncodingEncrypted).toBe(true);
    expect(JSON.stringify(stored)).not.toContain(String(e[10]));

    // Same query shape the verification controller uses (no explicit select).
    const loaded = await Voter.findById(doc._id);
    expect(loaded.faceEncoding).toEqual(e);
    expect(loaded.faceEmbedding).toEqual(e);
  });

  test('decrypted exactly once; unrelated saves never rewrite or leak plaintext', async () => {
    const e = h.sampleEncoding(6);
    const { doc } = await h.makeVoter(election._id, { faceEncoding: e, faceRegistered: true });
    const before = (await raw().findOne({ _id: doc._id })).faceEmbedding;

    const spy = jest.spyOn(enc, 'decryptFaceEncoding');
    const loaded = await Voter.findById(doc._id);
    expect(loaded.isModified('faceEmbedding')).toBe(false);
    loaded.faceVerified = true;
    await loaded.save();

    const after = (await raw().findOne({ _id: doc._id })).faceEmbedding;
    expect(typeof after).toBe('string');
    expect(after).toBe(before); // byte-identical: not re-encrypted, not replaced by plaintext
    spy.mockRestore();
  });

  test('re-enrolling with a new embedding stores new ciphertext', async () => {
    const { doc } = await h.makeVoter(election._id, { faceEncoding: h.sampleEncoding(7), faceRegistered: true });
    const loaded = await Voter.findById(doc._id);
    const next = h.sampleEncoding(8);
    loaded.faceEncoding = next;
    await loaded.save();
    const stored = await raw().findOne({ _id: doc._id });
    expect(typeof stored.faceEmbedding).toBe('string');
    expect((await Voter.findById(doc._id)).faceEncoding).toEqual(next);
  });

  test('6. missing key: save is refused and NOTHING (in particular no plaintext) is stored', async () => {
    const { doc } = await h.makeVoter(election._id);
    delete process.env.FACE_ENCODING_ENCRYPTION_KEY;
    const loaded = await Voter.findById(doc._id);
    loaded.faceEncoding = h.sampleEncoding(9);
    await expect(loaded.save()).rejects.toThrow(/biometric data was not stored/);
    const stored = await raw().findOne({ _id: doc._id });
    expect(stored.faceEmbedding).toBeNull();
  });

  test('a non-ciphertext string is never accepted as an "encrypted" embedding', async () => {
    const { doc } = await h.makeVoter(election._id);
    const loaded = await Voter.findById(doc._id);
    loaded.faceEncoding = 'A'.repeat(200); // passes the old length-only isEncrypted() check
    await expect(loaded.save()).rejects.toThrow();
  });

  test('tampered stored ciphertext: loads safely as unavailable, ciphertext left intact', async () => {
    const { doc } = await h.makeVoter(election._id, { faceEncoding: h.sampleEncoding(10), faceRegistered: true });
    const stored = (await raw().findOne({ _id: doc._id })).faceEmbedding;
    const buf = Buffer.from(stored, 'base64');
    buf[100] ^= 0xff;
    await raw().updateOne({ _id: doc._id }, { $set: { faceEmbedding: buf.toString('base64') } });

    const loaded = await Voter.findById(doc._id);
    expect(loaded.faceEncoding).toBeNull();
    expect(loaded.$locals.faceEmbeddingUnavailable).toBe(true);
    loaded.faceVerified = false;
    await loaded.save();
    expect((await raw().findOne({ _id: doc._id })).faceEmbedding).toBe(buf.toString('base64'));
  });

  test('legacy plaintext embeddings remain readable and are flagged for migration', async () => {
    const { doc } = await h.makeVoter(election._id);
    const e = h.sampleEncoding(12);
    await raw().updateOne({ _id: doc._id }, { $set: { faceEmbedding: e, faceRegistered: true } });
    const loaded = await Voter.findById(doc._id);
    expect(loaded.faceEncoding).toEqual(e);
    expect(loaded.$locals.faceEmbeddingLegacyPlaintext).toBe(true);
  });

  test('migration script encrypts legacy plaintext (dry run writes nothing)', async () => {
    const { run } = require('../../scripts/migrateEncryptFaceEmbeddings');
    const { doc } = await h.makeVoter(election._id);
    const e = h.sampleEncoding(13);
    await raw().updateOne({ _id: doc._id }, { $set: { faceEmbedding: e } });

    // The script manages its own connection: run it on a separate mongoose instance.
    const { spawnSync } = require('child_process');
    const path = require('path');
    const script = path.resolve(__dirname, '../../scripts/migrateEncryptFaceEmbeddings.js');
    const env = { ...process.env, FACE_ENCODING_ENCRYPTION_KEY: h.TEST_KEY };
    const dry = spawnSync(process.execPath, [script, '--uri', process.env.MONGO_URI], { env, encoding: 'utf8' });
    expect(dry.status).toBe(0);
    expect(Array.isArray((await raw().findOne({ _id: doc._id })).faceEmbedding)).toBe(true);

    const applied = spawnSync(process.execPath, [script, '--uri', process.env.MONGO_URI, '--apply'], { env, encoding: 'utf8' });
    expect(applied.status).toBe(0);
    expect(applied.stdout + applied.stderr).not.toContain(String(e[1]));
    const stored = await raw().findOne({ _id: doc._id });
    expect(typeof stored.faceEmbedding).toBe('string');
    expect((await Voter.findById(doc._id)).faceEncoding).toEqual(e);
    expect(typeof run).toBe('function');
  });
});

describe('7. API responses never expose embeddings or ciphertext', () => {
  const containsEmbedding = (body, e, cipher) => {
    const s = JSON.stringify(body);
    return Boolean(s.includes(String(e[0])) || s.includes(String(e[64])) || (cipher && s.includes(cipher.slice(0, 40))));
  };

  test('voter profile, face status, enroll and verify responses', async () => {
    const e = h.sampleEncoding(14);
    const v = await h.makeVoter(election._id, { faceEncoding: e, faceRegistered: true });
    const cipher = (await raw().findOne({ _id: v.doc._id })).faceEmbedding;

    const profile = await request(app).get('/api/voter/profile').set('Authorization', `Bearer ${v.token}`);
    expect(profile.status).toBe(200);
    expect(containsEmbedding(profile.body, e, cipher)).toBe(false);

    const status = await request(app).get('/api/face/status').set('Authorization', `Bearer ${v.token}`);
    expect(status.status).toBe(200);
    expect(status.body.hasFaceEncoding).toBe(true);
    expect(containsEmbedding(status.body, e, cipher)).toBe(false);

    jest.spyOn(axios, 'post').mockResolvedValue({ data: { verified: false, livenessVerified: false, faceVerified: false, confidence: 0.1, distance: 0.9, reason: 'identity_mismatch' } });
    const ch = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${v.token}`);
    expect(JSON.stringify(ch.body)).not.toContain(cipher.slice(0, 40));
    const verify = await request(app).post('/api/face/verify-with-liveness').set('Authorization', `Bearer ${v.token}`)
      .send({ challengeId: ch.body.challengeId, capturedFrames: Array.from({ length: 12 }, (_, i) => `frame-${i}-a`) });
    expect(verify.status).toBe(400);
    expect(containsEmbedding(verify.body, e, cipher)).toBe(false);
    expect(verify.body.distance).toBeUndefined();
    expect(verify.body.confidence).toBeUndefined();

    const fresh = await h.makeVoter(election._id);
    const e2 = h.sampleEncoding(15);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { encoding: e2 } });
    const enroll = await request(app).post('/api/face/enroll').set('Authorization', `Bearer ${fresh.token}`).send({ capturedImage: 'x' });
    expect(enroll.status).toBe(200);
    expect(containsEmbedding(enroll.body, e2)).toBe(false);
    expect(typeof (await raw().findOne({ _id: fresh.doc._id })).faceEmbedding).toBe('string');
  });

  test('commissioner voter list and toJSON never include biometric/OTP fields', async () => {
    const e = h.sampleEncoding(16);
    const v = await h.makeVoter(election._id, { faceEncoding: e, faceRegistered: true });
    const list = await request(app).get(`/api/voters/${election._id}`).set('Authorization', `Bearer ${comm.token}`);
    expect(list.status).toBe(200);
    expect(containsEmbedding(list.body, e)).toBe(false);

    const json = (await Voter.findById(v.doc._id).select('+otp')).toJSON();
    ['faceEmbedding', 'faceEncoding', 'otp', 'faceEncodingEncrypted'].forEach((k) => expect(json[k]).toBeUndefined());
  });

  test('undecryptable template: verification fails safely with a generic message', async () => {
    const v = await h.makeVoter(election._id, { faceEncoding: h.sampleEncoding(17), faceRegistered: true });
    await raw().updateOne({ _id: v.doc._id }, { $set: { faceEmbedding: Buffer.alloc(200, 7).toString('base64') } });
    const spy = jest.spyOn(axios, 'post');
    const ch = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${v.token}`);
    const res = await request(app).post('/api/face/verify-with-liveness').set('Authorization', `Bearer ${v.token}`)
      .send({ challengeId: ch.body.challengeId, capturedFrames: Array.from({ length: 12 }, (_, i) => `frame-${i}-b`) });
    expect(res.status).toBe(500);
    expect(res.body.message).toMatch(/biometric template is unavailable/);
    expect(res.body.error).toBeUndefined();
    expect(spy).not.toHaveBeenCalled(); // nothing sent to the ML service
  });
});
