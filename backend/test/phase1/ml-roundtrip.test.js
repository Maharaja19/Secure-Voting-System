/**
 * Optional backend -> real ML service round trip (skipped unless ML_SERVICE_URL
 * is set, e.g. ML_SERVICE_URL=http://127.0.0.1:5001).
 *
 * Uses a synthetic, face-free image only (no real biometric data), so it
 * verifies transport, error propagation and that nothing is stored when the
 * ML service rejects an image. Template matching itself is covered with
 * synthetic embeddings in biometric-encryption.test.js.
 */
const h = require('./helpers');
h.setupTestEnv('ml');
const ML_URL = process.env.ML_SERVICE_URL;
if (ML_URL) process.env.FACE_RECOGNITION_API_URL = ML_URL;

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const zlib = require('zlib');
const request = require('supertest');
const mongoose = require('mongoose');

// 64x64 uniform grey PNG built in-process (no external fixtures).
const syntheticPng = (shade = 128) => {
  const w = 64, hgt = 64;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(hgt, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: hgt }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 100 + (shade % 100))])));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
};

const maybe = ML_URL ? describe : describe.skip;

maybe('backend <-> real ML service', () => {
  let app;
  beforeAll(async () => { app = await h.connectApp(); }, 30000);
  afterAll(async () => { await h.teardown(); });

  test('commissioner upload of a face-free image is rejected by ML and nothing is stored', async () => {
    const comm = await h.makeCommissioner('ml');
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    const res = await request(app).post('/api/face/upload')
      .set('Authorization', `Bearer ${comm.token}`)
      .send({ voterId: v.doc._id.toString(), image: syntheticPng() });
    expect(res.status).toBe(400);
    const stored = await mongoose.connection.db.collection('voters').findOne({ _id: v.doc._id });
    expect(stored.faceEmbedding).toBeNull();
    expect(stored.faceRegistered).toBe(false);
  }, 30000);

  test('liveness verification reaches the real ML service (authenticated) and fails closed on face-free frames', async () => {
    const comm = await h.makeCommissioner('ml2');
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id, { faceEncoding: h.sampleEncoding(3), faceRegistered: true });
    const stored = await mongoose.connection.db.collection('voters').findOne({ _id: v.doc._id });
    expect(typeof stored.faceEmbedding).toBe('string');
    const ch = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${v.token}`);
    expect(ch.status).toBe(200);
    const frames = Array.from({ length: 12 }, (_, i) => syntheticPng(i));
    const res = await request(app).post('/api/face/verify-with-liveness')
      .set('Authorization', `Bearer ${v.token}`)
      .send({ challengeId: ch.body.challengeId, capturedFrames: frames });
    expect(res.status).toBe(400);
    expect(res.body.verified).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain(stored.faceEmbedding.slice(0, 30));
    expect((await mongoose.connection.db.collection('voters').findOne({ _id: v.doc._id })).faceVerified).toBe(false);
  }, 60000);

  test('the real ML service rejects requests without the internal token', async () => {
    const axios = require('axios');
    const err = await axios.post(`${ML_URL}/encode-face`, { image: syntheticPng() }).catch((e) => e);
    expect(err.response.status).toBe(401);
    const health = await axios.get(`${ML_URL}/health`);
    expect(health.status).toBe(200);
  });
});

if (!ML_URL) {
  test('ML round trip skipped (set ML_SERVICE_URL to enable)', () => {});
}
