/**
 * Ballot service — the only code path that records votes.
 *
 * Guarantees (Phase 1):
 *   - All-or-nothing: every selection of a submission (participations, ballots,
 *     tally counters, voter flags) commits in ONE MongoDB transaction, or nothing
 *     is written. There is no non-transactional fallback: if the deployment
 *     cannot run transactions (standalone mongod), voting fails closed with 503.
 *   - One vote per voter per post: enforced by the unique index on
 *     VoterParticipation inside the transaction (concurrency/replay safe).
 *   - Ballot records hold no voter identity (see models/AnonymousBallot.js).
 *   - Nothing here logs voter identity together with a candidate choice.
 */

const mongoose = require("mongoose");
const crypto = require("crypto");
const Election = require("../models/Election");
const VoterParticipation = require("../models/VoterParticipation");
const AnonymousBallot = require("../models/AnonymousBallot");
const Vote = require("../models/Vote"); // legacy, read-only (pre-migration records)

class BallotError extends Error {
    constructor(status, message, extra = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}

const TRANSACTION_UNSUPPORTED_CODES = new Set([20 /* IllegalOperation */, 263 /* OperationNotSupportedInTransaction */]);

const isTransactionUnsupported = (error) =>
    Boolean(error) && (
        TRANSACTION_UNSUPPORTED_CODES.has(error.code) ||
        /Transaction numbers are only allowed|replica set member or mongos|standalone/i.test(error.message || "")
    );

/**
 * Validate a list of { post, candidate } selections against the election and
 * the voter's existing participation flags. Returns a list of error strings;
 * nothing is written. The whole submission is rejected if any entry is invalid.
 */
const validateSelections = (election, voter, selections) => {
    const errors = [];
    if (!Array.isArray(selections) || selections.length === 0) {
        return ["At least one vote is required"];
    }
    const seenPosts = new Set();
    for (const selection of selections) {
        const post = selection && selection.post;
        const candidate = selection && selection.candidate;
        if (typeof post !== "string" || typeof candidate !== "string" || !post || !candidate) {
            errors.push("Each vote must include a post and a candidate");
            continue;
        }
        if (seenPosts.has(post)) {
            errors.push(`Duplicate selection for post: ${post}`);
            continue;
        }
        seenPosts.add(post);
        const postObj = election.posts.find((p) => p.postName === post);
        if (!postObj) {
            errors.push(`Invalid post: ${post}`);
            continue;
        }
        if (!postObj.candidates.some((c) => c.name === candidate)) {
            errors.push(`Invalid candidate for post: ${post}`);
            continue;
        }
        if (voter.votes && voter.votes.get(post)) {
            errors.push(`Already voted for post: ${post}`);
        }
    }
    return errors;
};

/**
 * Atomically record a voter's selections.
 *
 * @param {object} params
 * @param {Document} params.voter         Voter document (election-scoped, OTP-verified)
 * @param {Document} params.election     Election document (status already checked)
 * @param {Array<{post,candidate}>} params.selections
 * @param {boolean} params.markElectionComplete  set voter.votes[electionId]=true (batch semantics)
 * @returns {Promise<{posts: string[]}>}
 * @throws {BallotError}
 */
const castBallots = async ({ voter, election, selections, markElectionComplete }) => {
    const errors = validateSelections(election, voter, selections);
    if (errors.length > 0) {
        throw new BallotError(400, errors.length === 1 ? errors[0] : "Invalid vote submission", { errors });
    }

    const electionId = election._id;
    const voterId = voter._id;
    // Shuffle (Fisher-Yates, CSPRNG) so write order does not mirror form order.
    const ordered = [...selections];
    for (let i = ordered.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    }

    let session;
    try {
        session = await mongoose.startSession();
        await session.withTransaction(async () => {
            // Legacy guard for voters who voted before the ballot migration ran.
            const legacy = await Vote.exists({
                voterId,
                electionId,
                post: { $in: ordered.map((s) => s.post) }
            }).session(session);
            if (legacy) {
                throw new BallotError(400, "You have already voted for this post");
            }

            // 1. Participation (unique index => duplicate submissions abort the txn)
            await VoterParticipation.insertMany(
                ordered.map((s) => ({ voterId, electionId, post: s.post })),
                { session, ordered: true }
            );

            // 2. Anonymous ballots (no voter reference, random ids)
            await AnonymousBallot.insertMany(
                ordered.map((s) => ({ electionId, post: s.post, candidate: s.candidate })),
                { session, ordered: true }
            );

            // 3. Denormalised tally counters (same transaction; options object
            //    carries both arrayFilters and session).
            for (const s of ordered) {
                // Filter must match the exact post+candidate: Election has
                // timestamps, so modifiedCount is 1 even when $inc matches nothing.
                const result = await Election.updateOne(
                    {
                        _id: electionId,
                        posts: { $elemMatch: { postName: s.post, "candidates.name": s.candidate } }
                    },
                    { $inc: { "posts.$[p].candidates.$[c].votes": 1 } },
                    {
                        arrayFilters: [{ "p.postName": s.post }, { "c.name": s.candidate }],
                        session
                    }
                );
                if (result.matchedCount !== 1) {
                    // Election changed concurrently (post/candidate removed): abort everything.
                    throw new BallotError(409, "Election configuration changed. Please reload and try again.");
                }
            }

            // 4. Voter participation flags + single-use OTP
            for (const s of ordered) {
                voter.votes.set(s.post, true);
            }
            if (markElectionComplete) {
                voter.votes.set(electionId.toString(), true);
            }
            voter.otpUsed = true;
            voter.markModified("votes");
            await voter.save({ session });
        });
    } catch (error) {
        if (error instanceof BallotError) throw error;
        if (error && error.code === 11000) {
            throw new BallotError(400, "You have already voted for this post", { error: "Duplicate vote detected" });
        }
        if (isTransactionUnsupported(error)) {
            console.error("[Voting] MongoDB transactions unavailable; refusing to record votes non-atomically");
            throw new BallotError(503, "Voting is temporarily unavailable. Please try again later.");
        }
        console.error("[Voting] Transaction failed:", error.message);
        throw new BallotError(500, "Voting failed. No vote was recorded. Please try again.");
    } finally {
        if (session) await session.endSession();
    }

    return { posts: selections.map((s) => s.post) };
};

/**
 * Per-(post, candidate) counts in the historical aggregate shape:
 *   [{ _id: { post, candidate }, count }]
 * Includes legacy Vote records that have not been migrated yet. The migration
 * moves (not copies) records, so nothing is counted twice.
 */
const tallyResults = async (electionId) => {
    const id = new mongoose.Types.ObjectId(String(electionId));
    const pipeline = [
        { $match: { electionId: id } },
        { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } }
    ];
    const [ballots, legacy] = await Promise.all([
        AnonymousBallot.aggregate(pipeline),
        Vote.aggregate(pipeline)
    ]);
    const merged = new Map();
    for (const row of [...ballots, ...legacy]) {
        const key = JSON.stringify([row._id.post, row._id.candidate]);
        const prev = merged.get(key);
        merged.set(key, { _id: row._id, count: (prev ? prev.count : 0) + row.count });
    }
    return [...merged.values()].sort((a, b) =>
        a._id.post < b._id.post ? -1 : a._id.post > b._id.post ? 1 : b.count - a.count
    );
};

/** Number of per-post votes cast (same semantics as the former Vote count). */
const countVotesCast = async (electionId) => {
    const [participations, legacy] = await Promise.all([
        VoterParticipation.countDocuments({ electionId }),
        Vote.countDocuments({ electionId })
    ]);
    return participations + legacy;
};

/** Ensure collections/indexes exist (clustered ballot collection must be created up front). */
const ensureVotingCollections = async () => {
    await Promise.all([AnonymousBallot.init(), VoterParticipation.init()]);
};

module.exports = {
    castBallots,
    tallyResults,
    countVotesCast,
    validateSelections,
    ensureVotingCollections,
    isTransactionUnsupported,
    BallotError
};
