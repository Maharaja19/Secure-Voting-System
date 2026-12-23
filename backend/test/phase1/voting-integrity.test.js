/**
 * D1-D3: duplicate prevention, batch atomicity, concurrency, transaction
 * rollback, ballot/identity separation, event payloads, results, migration.
 * Runs against a REPLICA SET (real transactions).
 */
const h = require('./helpers');
h.setupTestEnv('voting');

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const path = require('path');
const { spawnSync } = require('child_process');
const request = require('supertest');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const Vote = require('../../models/Vote');
const VoterParticipation = require('../../models/VoterParticipation');
const AnonymousBallot = require('../../models/AnonymousBallot');
const eventBus = require('../../events/eventBus');
const { castBallots, tallyResults, BallotError } = require('../../services/ballotService');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

let app;
let comm;

beforeAll(async () => {
  app = await h.connectApp();
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) throw new Error('voting-integrity tests require a replica set');
  comm = await h.makeCommissioner('voting');
}, 30000);

afterAll(async () => {
  await h.teardown();
});

jest.setTimeout(60000);

beforeEach(() => _resetMemoryStore());

const batchVote = (voter, election, votes, otp = h.KNOWN_OTP) =>
  request(app).post('/api/election/batch-vote')
    .set('Authorization', `Bearer ${voter.token}`)
    .send({ electionId: election._id.toString(), otp, votes });

const singleVote = (voter, election, post, candidate) =>
  request(app).post('/api/election/vote')
    .set('Authorization', `Bearer ${voter.token}`)
    .send({ electionId: election._id.toString(), otp: h.KNOWN_OTP, post, candidate });

const counters = async (electionId) => {
  const e = await Election.findById(electionId);
  const out = {};
  e.posts.forEach((p) => p.candidates.forEach((c) => { out[`${p.postName}/${c.name}`] = c.votes; }));
  return out;
};

describe('happy path and duplicate prevention', () => {
  test('batch vote records participation + anonymous ballots + counters in one go', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    const res = await batchVote(v, election, [
      { post: 'President', candidate: 'Alice' },
      { post: 'Secretary', candidate: 'Dan' }
    ]);
    expect(res.status).toBe(200);
    expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(2);
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(2);
    expect(await counters(election._id)).toEqual({
      'President/Alice': 1, 'President/Bob': 0, 'Secretary/Carol': 0, 'Secretary/Dan': 1
    });
    const voter = await Voter.findById(v.doc._id);
    expect(voter.otpUsed).toBe(true);
    expect(voter.votes.get(election._id.toString())).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/Alice|Dan/);
  });

  test('a second submission is rejected and nothing else is recorded', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    expect((await singleVote(v, election, 'President', 'Alice')).status).toBe(200);
    // OTP is single use; even with a fresh OTP the participation index blocks a 2nd vote.
    await Voter.updateOne({ _id: v.doc._id }, { $set: { otpUsed: false } });
    const again = await singleVote(v, election, 'President', 'Bob');
    expect(again.status).toBe(400);
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(1);
    expect((await counters(election._id))['President/Bob']).toBe(0);
  });

  test('the unique participation index blocks duplicates even if the voter flags are stale', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    await castBallots({ voter: await Voter.findById(v.doc._id), election, selections: [{ post: 'President', candidate: 'Alice' }] });
    const stale = await Voter.findById(v.doc._id);
    stale.votes = new Map(); // simulate stale in-memory state
    await expect(castBallots({ voter: stale, election, selections: [{ post: 'President', candidate: 'Bob' }] }))
      .rejects.toMatchObject({ status: 400 });
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(1);
  });
});

describe('batch atomicity (all-or-nothing)', () => {
  test.each([
    ['invalid candidate', [{ post: 'President', candidate: 'Alice' }, { post: 'Secretary', candidate: 'Mallory' }]],
    ['invalid post', [{ post: 'President', candidate: 'Alice' }, { post: 'Treasurer', candidate: 'Eve' }]],
    ['duplicate post in one batch', [{ post: 'President', candidate: 'Alice' }, { post: 'President', candidate: 'Bob' }]],
    ['malformed entry', [{ post: 'President', candidate: 'Alice' }, null]]
  ])('%s: whole batch rejected, zero writes', async (_label, votes) => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    const before = await counters(election._id);
    const res = await batchVote(v, election, votes);
    expect(res.status).toBe(400);
    expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(0);
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(0);
    expect(await counters(election._id)).toEqual(before);
    expect((await Voter.findById(v.doc._id)).otpUsed).toBe(false);
  });

  test('failure INSIDE the transaction rolls back participations, ballots AND counters', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    // In-memory election that still lists a candidate removed from the database:
    // validation passes, the counter update matches nothing, the txn must abort.
    const stale = await Election.findById(election._id);
    await Election.updateOne({ _id: election._id }, { $pull: { 'posts.$[p].candidates': { name: 'Dan' } } },
      { arrayFilters: [{ 'p.postName': 'Secretary' }] });
    await expect(castBallots({
      voter: await Voter.findById(v.doc._id),
      election: stale,
      selections: [{ post: 'President', candidate: 'Alice' }, { post: 'Secretary', candidate: 'Dan' }],
      markElectionComplete: true
    })).rejects.toMatchObject({ status: 409 });
    expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(0);
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(0);
    expect((await counters(election._id))['President/Alice']).toBe(0); // counter rolled back
    const voter = await Voter.findById(v.doc._id);
    expect(voter.otpUsed).toBe(false);
    expect(voter.votes.get('President')).toBeUndefined();
  });
});

describe('concurrency', () => {
  test('15 concurrent submissions by one voter: exactly one succeeds', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    const votes = [{ post: 'President', candidate: 'Bob' }, { post: 'Secretary', candidate: 'Carol' }];
    const results = await Promise.all(Array.from({ length: 15 }, () => batchVote(v, election, votes)));
    const ok = results.filter((r) => r.status === 200);
    expect(ok.length).toBe(1);
    results.filter((r) => r.status !== 200).forEach((r) => expect([400, 403, 412, 429]).toContain(r.status));
    expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(2);
    expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(2);
    expect(await counters(election._id)).toEqual({
      'President/Alice': 0, 'President/Bob': 1, 'Secretary/Carol': 1, 'Secretary/Dan': 0
    });
  });

  test('25 voters voting concurrently: tallies, ballots and participations agree exactly', async () => {
    const election = await h.makeElection(comm.doc._id);
    const voters = await Promise.all(Array.from({ length: 25 }, () => h.makeVoter(election._id)));
    const results = await Promise.all(voters.map((v, i) => batchVote(v, election, [
      { post: 'President', candidate: i % 3 === 0 ? 'Alice' : 'Bob' },
      { post: 'Secretary', candidate: i % 2 === 0 ? 'Carol' : 'Dan' }
    ])));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const tally = await tallyResults(election._id);
    const t = Object.fromEntries(tally.map((r) => [`${r._id.post}/${r._id.candidate}`, r.count]));
    expect(t).toEqual({ 'President/Alice': 9, 'President/Bob': 16, 'Secretary/Carol': 13, 'Secretary/Dan': 12 });
    expect(await counters(election._id)).toEqual(t);
    expect(await VoterParticipation.countDocuments({ electionId: election._id })).toBe(50);
  });
});

describe('ballot / identity separation (application records)', () => {
  test('ballot documents contain no identity, no timestamps, random UUID ids', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    await batchVote(v, election, [{ post: 'President', candidate: 'Alice' }]);
    const ballots = await mongoose.connection.db.collection('anonymous_ballots').find({ electionId: election._id }).toArray();
    expect(ballots).toHaveLength(1);
    expect(Object.keys(ballots[0]).sort()).toEqual(['_id', 'candidate', 'electionId', 'post']);
    expect(ballots[0]._id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(JSON.stringify(ballots)).not.toContain(v.doc._id.toString());
  });

  test('participation documents contain no candidate choice', async () => {
    const parts = await mongoose.connection.db.collection('voter_participations').find({}).limit(20).toArray();
    expect(parts.length).toBeGreaterThan(0);
    parts.forEach((p) => {
      expect(Object.keys(p).sort()).toEqual(['_id', 'electionId', 'post', 'voterId']);
    });
  });

  test('ballot collection is clustered on the random id (physical order != insertion order)', async () => {
    const [info] = await mongoose.connection.db.listCollections({ name: 'anonymous_ballots' }).toArray();
    expect(info.options.clusteredIndex).toBeDefined();
    const election = await h.makeElection(comm.doc._id);
    const inserted = [];
    for (let i = 0; i < 30; i++) {
      const v = await h.makeVoter(election._id);
      await castBallots({ voter: await Voter.findById(v.doc._id), election, selections: [{ post: 'President', candidate: 'Alice' }] });
      const all = await AnonymousBallot.find({ electionId: election._id }).select('_id').lean();
      inserted.push(all.map((b) => b._id).find((id) => !inserted.includes(id)));
    }
    const natural = (await mongoose.connection.db.collection('anonymous_ballots')
      .find({ electionId: election._id }).sort({ $natural: 1 }).toArray()).map((b) => b._id);
    expect(natural).toEqual([...natural].sort()); // ordered by random key
    expect(natural).not.toEqual(inserted);        // not by insertion time
  });

  test('vote events carry neither voter identity nor candidate choices', async () => {
    const election = await h.makeElection(comm.doc._id);
    const v = await h.makeVoter(election._id);
    const payloads = [];
    const listener = (p) => payloads.push(JSON.stringify(p));
    eventBus.on('vote.batch_cast', listener);
    eventBus.on('vote.cast', listener);
    await batchVote(v, election, [{ post: 'President', candidate: 'Alice' }, { post: 'Secretary', candidate: 'Carol' }]);
    eventBus.off('vote.batch_cast', listener);
    eventBus.off('vote.cast', listener);
    expect(payloads.length).toBe(1);
    expect(payloads[0]).not.toContain(v.doc._id.toString());
    expect(payloads[0]).not.toMatch(/Alice|Carol|voterId|candidate/);
  });

  test('no Vote (legacy, linked) records are written any more', async () => {
    expect(await Vote.countDocuments({})).toBe(0);
  });
});

describe('election lifecycle and face-session enforcement are preserved', () => {
  test('cannot vote before start or after end', async () => {
    const upcoming = await h.makeElection(comm.doc._id, { startTime: new Date(Date.now() + 3600e3), endTime: new Date(Date.now() + 7200e3), resultTime: new Date(Date.now() + 9000e3) });
    const v1 = await h.makeVoter(upcoming._id);
    expect((await batchVote(v1, upcoming, [{ post: 'President', candidate: 'Alice' }])).status).toBe(403);
    const ended = await h.makeElection(comm.doc._id, { startTime: new Date(Date.now() - 7200e3), endTime: new Date(Date.now() - 3600e3), resultTime: new Date(Date.now() + 3600e3) });
    const v2 = await h.makeVoter(ended._id);
    expect((await batchVote(v2, ended, [{ post: 'President', candidate: 'Alice' }])).status).toBe(403);
    expect(await AnonymousBallot.countDocuments({ electionId: { $in: [upcoming._id, ended._id] } })).toBe(0);
  });

  test('expired face-verification session blocks voting (expiry field is now loaded)', async () => {
    const prev = process.env.FACE_VERIFICATION_REQUIRED;
    process.env.FACE_VERIFICATION_REQUIRED = 'true';
    try {
      const election = await h.makeElection(comm.doc._id);
      const v = await h.makeVoter(election._id, {
        faceEncoding: h.sampleEncoding(1), faceRegistered: true, faceVerified: true,
        faceVerificationExpiry: new Date(Date.now() - 60e3)
      });
      const res = await batchVote(v, election, [{ post: 'President', candidate: 'Alice' }]);
      expect(res.status).toBe(403);
      expect(res.body.sessionExpired).toBe(true);
      expect(await AnonymousBallot.countDocuments({ electionId: election._id })).toBe(0);
    } finally {
      process.env.FACE_VERIFICATION_REQUIRED = prev;
    }
  });
});

describe('results and legacy migration', () => {
  test('results combine anonymous ballots with not-yet-migrated legacy votes; migration preserves totals', async () => {
    const election = await h.makeElection(comm.doc._id);
    // 2 new-style votes
    for (const cand of ['Alice', 'Bob']) {
      const v = await h.makeVoter(election._id);
      await castBallots({ voter: await Voter.findById(v.doc._id), election, selections: [{ post: 'President', candidate: cand }] });
    }
    // 3 legacy linked records (as written by the pre-Phase-1 code)
    const legacyVoters = await Promise.all([1, 2, 3].map(() => h.makeVoter(election._id)));
    await mongoose.connection.db.collection('votes').insertMany(legacyVoters.map((v, i) => ({
      voterId: v.doc._id, electionId: election._id, post: 'President', candidate: i === 0 ? 'Bob' : 'Alice', timestamp: new Date()
    })));

    const t = async () => Object.fromEntries((await tallyResults(election._id)).map((r) => [`${r._id.post}/${r._id.candidate}`, r.count]));
    const before = await t();
    expect(before).toEqual({ 'President/Alice': 3, 'President/Bob': 2 });

    const script = path.resolve(__dirname, '../../scripts/migrateLegacyVotes.js');
    const dry = spawnSync(process.execPath, [script, '--uri', process.env.MONGO_URI], { encoding: 'utf8', env: process.env });
    expect(dry.status).toBe(0);
    expect(await Vote.countDocuments({ electionId: election._id })).toBe(3);

    const noUri = spawnSync(process.execPath, [script, '--apply'], { encoding: 'utf8', env: { ...process.env, MIGRATION_MONGO_URI: '' } });
    expect(noUri.status).not.toBe(0); // never falls back to MONGO_URI

    const applied = spawnSync(process.execPath, [script, '--uri', process.env.MONGO_URI, '--apply'], { encoding: 'utf8', env: process.env });
    expect(applied.status).toBe(0);
    expect(await Vote.countDocuments({})).toBe(0);
    expect(await t()).toEqual(before);
    for (const v of legacyVoters) {
      expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(1);
    }
    const ballots = await mongoose.connection.db.collection('anonymous_ballots').find({ electionId: election._id }).toArray();
    ballots.forEach((b) => expect(b.voterId).toBeUndefined());
  });

  test('published results endpoint reports correct counts', async () => {
    const election = await h.makeElection(comm.doc._id);
    for (const cand of ['Alice', 'Alice', 'Bob']) {
      const v = await h.makeVoter(election._id);
      await castBallots({ voter: await Voter.findById(v.doc._id), election, selections: [{ post: 'President', candidate: cand }], markElectionComplete: true });
    }
    await Election.updateOne({ _id: election._id }, { $set: {
      startTime: new Date(Date.now() - 3 * 3600e3), endTime: new Date(Date.now() - 2 * 3600e3), resultTime: new Date(Date.now() - 3600e3)
    } });
    const res = await request(app).get(`/api/election/${election._id}/published-results`);
    expect(res.status).toBe(200);
    const president = res.body.posts.find((p) => p.postName === 'President');
    const byName = Object.fromEntries(president.candidates.map((c) => [c.name, c.votes]));
    expect(byName).toEqual({ Alice: 2, Bob: 1 });
    expect(res.body.voterStatistics.votesCast).toBe(3);
  });
});
