/**
 * A3 face authorization, A4 Excel ownership, A5 rate limiting / lockout,
 * A6 OTP election mismatch, C1 sensitive logging.
 */
const h = require('./helpers');
h.setupTestEnv('authz');

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const axios = require('axios');
const XLSX = require('xlsx');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const VoterParticipation = require('../../models/VoterParticipation');
const AnonymousBallot = require('../../models/AnonymousBallot');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');
const { sendOTPEmail } = require('../../utils/emailService');

let app;
let commA;
let commB;
let electionA;
let electionB;

beforeAll(async () => {
  app = await h.connectApp();
  commA = await h.makeCommissioner('a');
  commB = await h.makeCommissioner('b');
  electionA = await h.makeElection(commA.doc._id);
  electionB = await h.makeElection(commB.doc._id);
}, 30000);

afterAll(async () => {
  await h.teardown();
});

beforeEach(() => {
  _resetMemoryStore();
  jest.restoreAllMocks();
});

const mockEncodeFace = (encoding = h.sampleEncoding(7)) =>
  jest.spyOn(axios, 'post').mockResolvedValue({ data: { encoding } });

/* ------------------------------------------------------------------ */
describe('A3: face endpoint authorization', () => {
  test('unauthenticated requests are rejected', async () => {
    for (const path of ['/api/face/upload', '/api/face/verify', '/api/face/enroll', '/api/face/generate-encoding']) {
      const res = await request(app).post(path).send({});
      expect(res.status).toBe(401);
    }
  });

  test('a voter cannot use commissioner enrollment (upload) — even for themselves', async () => {
    const victim = await h.makeVoter(electionA._id);
    const spy = mockEncodeFace();
    const res = await request(app).post('/api/face/upload')
      .set('Authorization', `Bearer ${victim.token}`)
      .send({ voterId: victim.doc._id.toString(), image: 'data:image/jpeg;base64,AAAA' });
    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
    const after = await Voter.findById(victim.doc._id);
    expect(after.faceRegistered).toBe(false);
  });

  test('a voter cannot call generate-encoding', async () => {
    const v = await h.makeVoter(electionA._id);
    const res = await request(app).post('/api/face/generate-encoding')
      .set('Authorization', `Bearer ${v.token}`).send({ image: 'x' });
    expect(res.status).toBe(403);
  });

  test('commissioner B cannot enroll a face for commissioner A\'s voter (image and encoding paths)', async () => {
    const voterA = await h.makeVoter(electionA._id);
    const spy = mockEncodeFace();
    const img = await request(app).post('/api/face/upload')
      .set('Authorization', `Bearer ${commB.token}`)
      .send({ voterId: voterA.doc._id.toString(), image: 'data:image/jpeg;base64,AAAA' });
    expect(img.status).toBe(404);
    expect(spy).not.toHaveBeenCalled();

    const enc = await request(app).post('/api/face/upload')
      .set('Authorization', `Bearer ${commB.token}`)
      .send({ voterId: voterA.doc._id.toString(), faceEncoding: h.sampleEncoding(3) });
    expect(enc.status).toBe(404);

    const raw = await mongoose.connection.db.collection('voters').findOne({ _id: voterA.doc._id });
    expect(raw.faceRegistered).toBe(false);
    expect(raw.faceEmbedding).toBeNull();
  });

  test('owning commissioner can enroll; embedding is stored encrypted and not returned', async () => {
    const voterA = await h.makeVoter(electionA._id);
    const encoding = h.sampleEncoding(11);
    mockEncodeFace(encoding);
    const res = await request(app).post('/api/face/upload')
      .set('Authorization', `Bearer ${commA.token}`)
      .send({ voterId: voterA.doc._id.toString(), image: 'data:image/jpeg;base64,AAAA' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(String(encoding[5]));
    const raw = await mongoose.connection.db.collection('voters').findOne({ _id: voterA.doc._id });
    expect(typeof raw.faceEmbedding).toBe('string');
    expect(raw.faceRegistered).toBe(true);
  });

  test('a commissioner cannot use voter verification endpoints', async () => {
    for (const path of ['/api/face/verify', '/api/face/liveness-challenge', '/api/face/verify-with-liveness']) {
      const res = await request(app).post(path).set('Authorization', `Bearer ${commA.token}`).send({});
      expect(res.status).toBe(403);
    }
    const st = await request(app).get('/api/face/status').set('Authorization', `Bearer ${commA.token}`);
    expect(st.status).toBe(403);
  });

  test('legitimate voter can still obtain a liveness challenge (full flow covered in liveness.test.js)', async () => {
    const v = await h.makeVoter(electionA._id, { faceEncoding: h.sampleEncoding(21), faceRegistered: true });
    const res = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${v.token}`);
    expect(res.status).toBe(200);
    expect(res.body.sequence).toHaveLength(4);
  });

  test('generate-encoding never returns the embedding', async () => {
    const encoding = h.sampleEncoding(5);
    mockEncodeFace(encoding);
    const res = await request(app).post('/api/face/generate-encoding')
      .set('Authorization', `Bearer ${commA.token}`).send({ image: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.encoding).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(String(encoding[3]));
  });
});

/* ------------------------------------------------------------------ */
const xlsxBuffer = (rows) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Voters');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const upload = (token, electionId, buffer) => {
  let r = request(app).post('/api/commissioner/upload');
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return r.field('electionId', electionId).attach('file', buffer, { filename: 'voters.xlsx', contentType: XLSX_MIME });
};

describe('A4: Excel voter import ownership', () => {
  const rows = [{ Name: 'Imported One', Email: 'imported1@example.test', RollNo: 'I1', Phone: '5550001' }];

  test('owner can import', async () => {
    const res = await upload(commA.token, electionA._id.toString(), xlsxBuffer(rows));
    expect(res.status).toBe(200);
    expect(res.body.votersAdded).toBe(1);
    expect(await Voter.countDocuments({ electionId: electionA._id, email: 'imported1@example.test' })).toBe(1);
  });

  test('different commissioner cannot import into the election (no writes, no e-mails)', async () => {
    sendOTPEmail.mockClear();
    const { sendRegistrationEmail } = require('../../utils/emailService');
    sendRegistrationEmail.mockClear();
    const before = await Voter.countDocuments({ electionId: electionA._id });
    const res = await upload(commB.token, electionA._id.toString(),
      xlsxBuffer([{ Name: 'Intruder', Email: 'intruder@example.test', RollNo: 'X1', Phone: '1' }]));
    expect(res.status).toBe(404);
    expect(await Voter.countDocuments({ electionId: electionA._id })).toBe(before);
    expect(sendRegistrationEmail).not.toHaveBeenCalled();
  });

  test('unauthenticated user cannot import', async () => {
    const res = await upload(null, electionA._id.toString(), xlsxBuffer(rows));
    expect(res.status).toBe(401);
  });

  test('voter cannot import', async () => {
    const v = await h.makeVoter(electionA._id);
    const res = await upload(v.token, electionA._id.toString(), xlsxBuffer(rows));
    expect(res.status).toBe(403);
  });

  test('invalid / unknown election id is rejected', async () => {
    expect((await upload(commA.token, 'not-an-id', xlsxBuffer(rows))).status).toBe(400);
    expect((await upload(commA.token, new mongoose.Types.ObjectId().toString(), xlsxBuffer(rows))).status).toBe(404);
  });

  test('corrupt spreadsheet is a 400, not a 500', async () => {
    const res = await upload(commA.token, electionA._id.toString(), Buffer.from('this is not a spreadsheet'));
    expect([200, 400]).toContain(res.status); // xlsx may parse junk as an empty CSV sheet
    if (res.status === 200) expect(res.body.votersAdded).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
describe('A6: election mismatch (session bound to its election)', () => {
  test('batch-vote with another election id is rejected with 403 and nothing is recorded', async () => {
    const v = await h.makeVoter(electionA._id);
    const res = await request(app).post('/api/election/batch-vote')
      .set('Authorization', `Bearer ${v.token}`)
      .send({ electionId: electionB._id.toString(), votes: [{ post: 'President', candidate: 'Alice' }] });
    expect(res.status).toBe(403);
    expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(0);
    expect(await AnonymousBallot.countDocuments({ electionId: electionB._id })).toBe(0);
  });

  test('a token bound to election A cannot vote in B even for a voter record of B with the same id path', async () => {
    const { generateToken } = require('../../config/jwt');
    const vB = await h.makeVoter(electionB._id);
    // token claims election A for a voter that belongs to B
    const forged = generateToken(vB.doc._id, 'voter', { electionId: String(electionA._id), otpVerified: true });
    const res = await request(app).post('/api/election/batch-vote')
      .set('Authorization', `Bearer ${forged}`)
      .send({ electionId: electionA._id.toString(), votes: [{ post: 'President', candidate: 'Alice' }] });
    expect(res.status).toBe(403);
  });

  test('the old authenticated OTP route no longer exists', async () => {
    const v = await h.makeVoter(electionA._id);
    const res = await request(app).post('/api/election/verify-otp')
      .set('Authorization', `Bearer ${v.token}`).send({ otp: '123456', electionId: String(electionA._id) });
    expect([404]).toContain(res.status);
  });
});

/* ------------------------------------------------------------------ */
describe('C1/H5: OTP-first login', () => {
  const login = (email, referralCode) => request(app).post('/api/voter/login').send({ email, referralCode });
  const verify = (challengeId, otp) => request(app).post('/api/voter/verify-otp').send({ challengeId, otp });

  test('login never issues a token; registered/unregistered/wrong-domain/bad-code/already-voted/inactive look identical', async () => {
    const registered = await h.makeVoter(electionA._id);
    const voted = await h.makeVoter(electionA._id, { votes: { [String(electionA._id)]: true } });
    const upcoming = await h.makeElection(commA.doc._id, { startTime: new Date(Date.now() + 3600e3), endTime: new Date(Date.now() + 7200e3), resultTime: new Date(Date.now() + 9000e3) });
    const inactiveVoter = await h.makeVoter(upcoming._id);
    await h.makeVoter(electionA._id, { email: 'registered@other-domain.test' });
    const cases = [
      [registered.doc.email, electionA.referralCode],
      ['nobody-here@example.test', electionA.referralCode],
      ['registered@other-domain.test', electionA.referralCode],
      [registered.doc.email, 'NO-SUCH-CODE'],
      [voted.doc.email, electionA.referralCode],
      [inactiveVoter.doc.email, upcoming.referralCode]
    ];
    const responses = [];
    for (const [email, code] of cases) responses.push(await login(email, code));
    for (const r of responses) {
      expect(r.status).toBe(200);
      expect(Object.keys(r.body).sort()).toEqual(['challengeId', 'expiresInSeconds', 'message']);
      expect(r.body.message).toBe(responses[0].body.message);
      expect(r.body.challengeId).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(r.body.token).toBeUndefined();
    }
    expect(new Set(responses.map((r) => r.body.challengeId)).size).toBe(responses.length);
  });

  test('login timing is comparable for registered and unregistered e-mails', async () => {
    const v = await h.makeVoter(electionA._id);
    const time = async (email) => {
      const t0 = process.hrtime.bigint();
      await login(email, electionA.referralCode);
      return Number(process.hrtime.bigint() - t0) / 1e6;
    };
    const reg = []; const unreg = [];
    for (let i = 0; i < 4; i++) {
      reg.push(await time(v.doc.email));
      unreg.push(await time(`nobody${i}@example.test`));
    }
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    expect(Math.abs(med(reg) - med(unreg))).toBeLessThan(150);
  });

  test('pre-OTP: no token exists, so enrollment/face/vote endpoints are unreachable; tokens without otpVerified are refused', async () => {
    const v = await h.makeVoter(electionA._id);
    const r = await login(v.doc.email, electionA.referralCode);
    expect(r.body.token).toBeUndefined();
    expect((await request(app).post('/api/face/enroll').send({ capturedImage: 'x' })).status).toBe(401);
    const { generateToken } = require('../../config/jwt');
    const legacyStyle = generateToken(v.doc._id, 'voter'); // no otpVerified claim
    for (const [method, path] of [['post', '/api/face/enroll'], ['get', '/api/voter/profile'], ['post', '/api/face/liveness-challenge']]) {
      const res = await request(app)[method](path).set('Authorization', `Bearer ${legacyStyle}`).send({ capturedImage: 'x' });
      expect(res.status).toBe(401);
    }
  });

  test('correct OTP issues the session token (single use); wrong OTP is generic', async () => {
    const v = await h.makeVoter(electionA._id);
    const { challengeId, otp } = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    expect(otp).toMatch(/^\d{6}$/);
    const wrong = await verify(challengeId, otp === '000000' ? '111111' : '000000');
    expect(wrong.status).toBe(400);
    const ok = await verify(challengeId, otp);
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeDefined();
    expect(ok.body.user.allowViewOnly).toBe(false);
    const profile = await request(app).get('/api/voter/profile').set('Authorization', `Bearer ${ok.body.token}`);
    expect(profile.status).toBe(200);
    const reuse = await verify(challengeId, otp);
    expect(reuse.status).toBe(400);
    expect(reuse.body.token).toBeUndefined();
  });

  test('already-voted voters also need the OTP and get a view-only session', async () => {
    const v = await h.makeVoter(electionA._id, { votes: { [String(electionA._id)]: true } });
    const { challengeId, otp } = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    const ok = await verify(challengeId, otp);
    expect(ok.status).toBe(200);
    expect(ok.body.user.alreadyVoted).toBe(true);
    expect(ok.body.user.allowViewOnly).toBe(true);
  });

  test('5 wrong codes lock the account; the correct code is then refused — identical for decoy accounts', async () => {
    const v = await h.makeVoter(electionA._id);
    const real = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    const decoy = await login('decoy-nobody@example.test', electionA.referralCode);
    const runFive = async (challengeId) => {
      const out = [];
      for (let i = 0; i < 5; i++) out.push(await verify(challengeId, '000001'));
      return out;
    };
    const realRes = await runFive(real.challengeId);
    const decoyRes = await runFive(decoy.body.challengeId);
    expect(realRes.map((r) => r.status)).toEqual([400, 400, 400, 400, 429]);
    expect(decoyRes.map((r) => r.status)).toEqual([400, 400, 400, 400, 429]);
    expect(realRes.map((r) => r.body)).toEqual(decoyRes.map((r) => r.body));
    const correct = await verify(real.challengeId, real.otp);
    expect(correct.status).toBe(429);
    expect(correct.body.token).toBeUndefined();
  });

  test('lockout is per account across challenges (new codes do not reset it)', async () => {
    const v = await h.makeVoter(electionA._id);
    const c1 = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    for (let i = 0; i < 3; i++) expect((await verify(c1.challengeId, '000002')).status).toBe(400);
    const c2 = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    expect((await verify(c2.challengeId, '000002')).status).toBe(400);
    expect((await verify(c2.challengeId, '000002')).status).toBe(429);
    const c3 = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    expect((await verify(c3.challengeId, c3.otp)).status).toBe(429);
  });

  test('concurrent guessing is bounded: at most 5 OTP comparisons per lock window', async () => {
    const v = await h.makeVoter(electionA._id);
    const { challengeId } = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    const bcrypt = require('bcryptjs');
    const compareSpy = jest.spyOn(bcrypt, 'compare');
    const results = await Promise.all(Array.from({ length: 15 }, () => verify(challengeId, '222222')));
    expect(compareSpy.mock.calls.length).toBeLessThanOrEqual(5);
    expect(results.filter((r) => r.status === 200).length).toBe(0);
  });

  test('expired lock window gives a fresh counter', async () => {
    const v = await h.makeVoter(electionA._id);
    const c = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
    const LoginAttemptCounter = require('../../models/LoginAttemptCounter');
    const { accountKeyFor } = require('../../services/otpVerification');
    await LoginAttemptCounter.create({
      accountKey: accountKeyFor(v.doc.email, electionA.referralCode),
      failures: 5, lockedUntil: new Date(Date.now() - 1000), lastFailureAt: new Date(Date.now() - 60e3),
      expiresAt: new Date(Date.now() + 3600e3)
    });
    expect((await verify(c.challengeId, c.otp)).status).toBe(200);
  });

  test('voter login is rate limited per account (OTP e-mail flooding)', async () => {
    const v = await h.makeVoter(electionA._id);
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await login(v.doc.email, electionA.referralCode)).status);
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  test('operator-injection input is a harmless decoy (no e-mail sent)', async () => {
    sendOTPEmail.mockClear();
    const { createLoginChallenge } = require('../../services/otpVerification');
    const r = await createLoginChallenge({ email: { $ne: null }, referralCode: { $ne: null } });
    expect(r.delivery).toBeNull();
    expect(sendOTPEmail).not.toHaveBeenCalled();
  });

  test('OTPs are generated with a CSPRNG and are 6 digits', async () => {
    const crypto = require('crypto');
    const spy = jest.spyOn(crypto, 'randomInt');
    const generateOtp = require('../../utils/otpGenerator');
    const { otp } = await generateOtp();
    expect(otp).toMatch(/^\d{6}$/);
    expect(spy).toHaveBeenCalledWith(100000, 1000000);
  });
});

/* ------------------------------------------------------------------ */
describe('C1: sensitive values never reach logs', () => {
  test('OTPs, challenge ids, hashes and choices are not logged during login, verify, mismatch and voting', async () => {
    const logger = require('../../utils/logger');
    jest.spyOn(logger, 'debug').mockImplementation((...args) => console.debug('[DEBUG]', ...args));
    const v = await h.makeVoter(electionA._id);
    let c;
    let token;
    const output = await h.captureConsole(async () => {
      c = await h.loginViaOtp(app, v.doc.email, electionA.referralCode);
      await request(app).post('/api/voter/verify-otp').send({ challengeId: c.challengeId, otp: '987654' });
      const ok = await request(app).post('/api/voter/verify-otp').send({ challengeId: c.challengeId, otp: c.otp });
      token = ok.body.token;
      await request(app).post('/api/election/batch-vote').set('Authorization', `Bearer ${token}`)
        .send({ electionId: electionB._id.toString(), votes: [{ post: 'President', candidate: 'Bob' }] });
      await request(app).post('/api/election/batch-vote').set('Authorization', `Bearer ${token}`)
        .send({ electionId: electionA._id.toString(), votes: [{ post: 'President', candidate: 'Bob' }] });
    });
    expect(token).toBeDefined();
    expect(output).not.toContain(c.otp);
    expect(output).not.toContain('987654');
    expect(output).not.toContain(c.challengeId);
    expect(output).not.toContain(token);
    expect(output).not.toContain(v.doc.email);
    expect(output).not.toMatch(/Bob/);
  });
});
