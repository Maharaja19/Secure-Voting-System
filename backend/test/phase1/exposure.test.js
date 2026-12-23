/**
 * C2: live candidate tallies are not exposed while voting is open.
 * H7: reports are not publicly reachable; reportPath is not in public responses.
 * M1: live-stats restricted to the owner or voters of that election.
 */
const h = require('./helpers');
h.setupTestEnv('exposure');

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const Election = require('../../models/Election');
const Voter = require('../../models/Voter');
const { castBallots } = require('../../services/ballotService');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

let app;
let owner;
let other;

beforeAll(async () => {
  app = await h.connectApp();
  owner = await h.makeCommissioner('own');
  other = await h.makeCommissioner('oth');
}, 30000);
afterAll(async () => { await h.teardown(); });
beforeEach(() => _resetMemoryStore());

const hasVotesKey = (obj) => JSON.stringify(obj).includes('"votes"');

const electionWithVotes = async () => {
  const election = await h.makeElection(owner.doc._id);
  for (const cand of ['Alice', 'Alice', 'Bob']) {
    const v = await h.makeVoter(election._id);
    await castBallots({ voter: await Voter.findById(v.doc._id), election, selections: [{ post: 'President', candidate: cand }], markElectionComplete: true });
  }
  return election;
};

const setPhase = (id, phase) => {
  const now = Date.now();
  const times = {
    ACTIVE: [now - 3600e3, now + 3600e3, now + 7200e3],
    COMPLETED: [now - 7200e3, now - 3600e3, now + 3600e3],
    RESULT_PUBLISHED: [now - 3 * 3600e3, now - 2 * 3600e3, now - 3600e3]
  }[phase];
  return Election.updateOne({ _id: id }, { $set: { startTime: new Date(times[0]), endTime: new Date(times[1]), resultTime: new Date(times[2]) } });
};

describe('C2: tallies hidden while voting is open', () => {
  test('public GET /api/election/:id exposes no counts during ACTIVE and COMPLETED; counts after publication', async () => {
    const e = await electionWithVotes();
    const active = await request(app).get(`/api/election/${e._id}`);
    expect(active.status).toBe(200);
    expect(hasVotesKey(active.body)).toBe(false);
    expect(active.body.posts[0].candidates.map((c) => c.name)).toEqual(['Alice', 'Bob']);

    await setPhase(e._id, 'COMPLETED');
    expect(hasVotesKey((await request(app).get(`/api/election/${e._id}`)).body)).toBe(false);

    await setPhase(e._id, 'RESULT_PUBLISHED');
    const pub = await request(app).get(`/api/election/${e._id}`);
    const pres = pub.body.posts.find((p) => p.postName === 'President');
    expect(Object.fromEntries(pres.candidates.map((c) => [c.name, c.votes]))).toEqual({ Alice: 2, Bob: 1 });
  });

  test('owner list and analytics hide counts while ACTIVE, show them after voting ends', async () => {
    const e = await electionWithVotes();
    const list = await request(app).get('/api/election/votes').set('Authorization', `Bearer ${owner.token}`);
    const mine = list.body.find((x) => String(x._id) === String(e._id));
    expect(mine.talliesVisible).toBe(false);
    expect(hasVotesKey(mine.posts)).toBe(false);
    expect(mine.reportPath).toBeUndefined();

    const an = await request(app).get(`/api/election/${e._id}/detailed-analytics`).set('Authorization', `Bearer ${owner.token}`);
    expect(an.status).toBe(200);
    expect(an.body.talliesVisible).toBe(false);
    expect(hasVotesKey(an.body.detailedResults)).toBe(false);
    expect(an.body.reportPath).toBeUndefined();

    await setPhase(e._id, 'COMPLETED');
    const an2 = await request(app).get(`/api/election/${e._id}/detailed-analytics`).set('Authorization', `Bearer ${owner.token}`);
    expect(an2.body.talliesVisible).toBe(true);
    const pres = an2.body.detailedResults.find((p) => p.postName === 'President');
    expect(Object.fromEntries(pres.candidates.map((c) => [c.name, c.votes]))).toEqual({ Alice: 2, Bob: 1 });
  });

  test('results endpoints stay closed before publication', async () => {
    const e = await electionWithVotes();
    expect((await request(app).get(`/api/election/${e._id}/published-results`)).status).toBe(403);
    const v = await h.makeVoter(e._id);
    expect((await request(app).get(`/api/election/${e._id}/results`).set('Authorization', `Bearer ${v.token}`)).status).toBe(403);
  });
});

describe('H7: reports', () => {
  const reportsDir = path.resolve(__dirname, '../../reports');
  const fileName = `election_phase1test_${Date.now()}.pdf`;

  afterAll(() => {
    const p = path.join(reportsDir, fileName);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  });

  test('report files are not served publicly', async () => {
    fs.mkdirSync(reportsDir, { recursive: true });
    fs.writeFileSync(path.join(reportsDir, fileName), '%PDF-1.4 synthetic test file, no voter data');
    const res = await request(app).get(`/reports/${fileName}`);
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('%PDF');
  });

  test('published results never include reportPath', async () => {
    const e = await electionWithVotes();
    await Election.updateOne({ _id: e._id }, { $set: { reportPath: `/reports/${fileName}`, reportGenerated: true } });
    await setPhase(e._id, 'RESULT_PUBLISHED');
    const pub = await request(app).get(`/api/election/${e._id}/published-results`);
    expect(pub.status).toBe(200);
    expect(pub.body.reportPath).toBeUndefined();
    const v = await h.makeVoter(e._id);
    const res = await request(app).get(`/api/election/${e._id}/results`).set('Authorization', `Bearer ${v.token}`);
    expect(res.body.reportPath).toBeUndefined();
  });

  test('only the owning commissioner can download the report', async () => {
    const e = await electionWithVotes();
    await setPhase(e._id, 'RESULT_PUBLISHED');
    expect((await request(app).get(`/api/election/${e._id}/report`)).status).toBe(401);
    expect((await request(app).get(`/api/election/${e._id}/report`).set('Authorization', `Bearer ${other.token}`)).status).toBe(404);
    const v = await h.makeVoter(e._id);
    expect((await request(app).get(`/api/election/${e._id}/report`).set('Authorization', `Bearer ${v.token}`)).status).toBe(403);
    const ok = await request(app).get(`/api/election/${e._id}/report`).set('Authorization', `Bearer ${owner.token}`);
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toMatch(/pdf/);
  });
});

describe('M1: live-stats authorization', () => {
  test('owner and own voters only; others get 404', async () => {
    const e = await electionWithVotes();
    const foreign = await h.makeElection(other.doc._id);
    const ownVoter = await h.makeVoter(e._id);
    const foreignVoter = await h.makeVoter(foreign._id);
    const get = (token) => request(app).get(`/api/election/${e._id}/live-stats`).set('Authorization', `Bearer ${token}`);
    expect((await request(app).get(`/api/election/${e._id}/live-stats`)).status).toBe(401);
    expect((await get(owner.token)).status).toBe(200);
    expect((await get(ownVoter.token)).status).toBe(200);
    expect((await get(other.token)).status).toBe(404);
    expect((await get(foreignVoter.token)).status).toBe(404);
    const body = (await get(owner.token)).body;
    expect(hasVotesKey(body)).toBe(false);
  });
});
