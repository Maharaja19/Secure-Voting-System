/**
 * D3: on a STANDALONE mongod (no transactions) voting must fail closed (503)
 * and write nothing — there is no non-atomic fallback any more.
 * Uses a disposable standalone server (default 127.0.0.1:27998).
 */
const h = require('./helpers');
h.setupTestEnv('standalone', { base: h.STANDALONE_URI });

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const VoterParticipation = require('../../models/VoterParticipation');
const AnonymousBallot = require('../../models/AnonymousBallot');

let app;

beforeAll(async () => {
  app = await h.connectApp();
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (hello.setName) throw new Error('this test requires a STANDALONE mongod');
}, 30000);

afterAll(async () => {
  await h.teardown();
});

test('batch vote returns 503 and records nothing when transactions are unavailable', async () => {
  const comm = await h.makeCommissioner('sa');
  const election = await h.makeElection(comm.doc._id);
  const v = await h.makeVoter(election._id);
  const res = await request(app).post('/api/election/batch-vote')
    .set('Authorization', `Bearer ${v.token}`)
    .send({ electionId: election._id.toString(), otp: h.KNOWN_OTP, votes: [
      { post: 'President', candidate: 'Alice' }, { post: 'Secretary', candidate: 'Carol' }
    ] });
  expect(res.status).toBe(503);
  expect(await VoterParticipation.countDocuments({})).toBe(0);
  expect(await AnonymousBallot.countDocuments({})).toBe(0);
  const e = await Election.findById(election._id);
  expect(e.posts.flatMap((p) => p.candidates.map((c) => c.votes))).toEqual([0, 0, 0, 0]);
  const voter = await Voter.findById(v.doc._id);
  expect(voter.otpUsed).toBe(false);
  expect(voter.votes.size).toBe(0);
});

test('single vote also fails closed', async () => {
  const comm = await h.makeCommissioner('sa2');
  const election = await h.makeElection(comm.doc._id);
  const v = await h.makeVoter(election._id);
  const res = await request(app).post('/api/election/vote')
    .set('Authorization', `Bearer ${v.token}`)
    .send({ electionId: election._id.toString(), otp: h.KNOWN_OTP, post: 'President', candidate: 'Alice' });
  expect(res.status).toBe(503);
  expect(await AnonymousBallot.countDocuments({})).toBe(0);
});
