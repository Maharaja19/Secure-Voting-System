/**
 * Migrate legacy Vote records (voterId + candidate in one document) into
 * VoterParticipation (identity, no choice) + AnonymousBallot (choice, no identity).
 *
 * Usage (dry run is the default and writes nothing):
 *   node scripts/migrateLegacyVotes.js --uri "<mongodb uri>"            # dry run
 *   node scripts/migrateLegacyVotes.js --uri "<mongodb uri>" --apply    # migrate
 *
 * The URI must be passed explicitly (MIGRATION_MONGO_URI or --uri); this script
 * never falls back to MONGO_URI from .env, to avoid accidental production runs.
 *
 * Safety properties:
 *   - Requires a replica set (transactions). Each chunk moves records atomically:
 *     insert participations + ballots AND delete the legacy Vote documents in one
 *     transaction, so results (which count ballots + remaining legacy votes) are
 *     never double counted or lost, even if the script is interrupted.
 *   - Idempotent: re-running continues with whatever legacy records remain.
 *   - Ballots within each chunk are shuffled before insert.
 *
 * NOT addressed by this script (operator actions, see
 * docs/security/ballot-privacy-architecture.md): the legacy linkage still exists
 * in backups, oplog history and any exports taken before migration.
 */

const mongoose = require("mongoose");
const crypto = require("crypto");
const Vote = require("../models/Vote");
const VoterParticipation = require("../models/VoterParticipation");
const AnonymousBallot = require("../models/AnonymousBallot");

const CHUNK_SIZE = 500;

const parseArgs = () => {
    const args = process.argv.slice(2);
    const uriIndex = args.indexOf("--uri");
    return {
        uri: uriIndex >= 0 ? args[uriIndex + 1] : process.env.MIGRATION_MONGO_URI,
        apply: args.includes("--apply")
    };
};

const shuffle = (items) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

const migrateChunk = async (votes) => {
    const session = await mongoose.startSession();
    let moved = 0;
    let duplicates = 0;
    try {
        await session.withTransaction(async () => {
            moved = 0;
            duplicates = 0;
            const participations = [];
            const ballots = [];
            for (const v of votes) {
                const exists = await VoterParticipation.exists({
                    voterId: v.voterId, electionId: v.electionId, post: v.post
                }).session(session);
                if (exists) {
                    // Should not happen (legacy unique index), but never create a 2nd ballot.
                    duplicates++;
                    continue;
                }
                participations.push({ voterId: v.voterId, electionId: v.electionId, post: v.post });
                ballots.push({ electionId: v.electionId, post: v.post, candidate: v.candidate });
            }
            if (participations.length) {
                await VoterParticipation.insertMany(participations, { session });
                await AnonymousBallot.insertMany(shuffle(ballots), { session });
            }
            await Vote.deleteMany({ _id: { $in: votes.map((v) => v._id) } }, { session });
            moved = participations.length;
        });
    } finally {
        await session.endSession();
    }
    return { moved, duplicates };
};

const run = async ({ uri, apply }) => {
    if (!uri) {
        throw new Error("Pass the target database explicitly: --uri <mongodb uri> (or MIGRATION_MONGO_URI)");
    }
    await mongoose.connect(uri);
    try {
        const hello = await mongoose.connection.db.admin().command({ hello: 1 });
        if (!hello.setName && hello.msg !== "isdbgrid") {
            throw new Error("Target is a standalone server; a replica set is required for atomic migration");
        }

        const total = await Vote.countDocuments({});
        console.log(`Legacy vote records found: ${total}`);
        if (!apply) {
            const byElection = await Vote.aggregate([{ $group: { _id: "$electionId", count: { $sum: 1 } } }]);
            byElection.forEach((e) => console.log(`  election ${e._id}: ${e.count} record(s)`));
            console.log("Dry run only. Re-run with --apply to migrate.");
            return { total, moved: 0, duplicates: 0, applied: false };
        }

        await AnonymousBallot.init();
        await VoterParticipation.init();

        let moved = 0;
        let duplicates = 0;
        for (;;) {
            const chunk = await Vote.find({}).limit(CHUNK_SIZE).lean();
            if (chunk.length === 0) break;
            const r = await migrateChunk(chunk);
            moved += r.moved;
            duplicates += r.duplicates;
            console.log(`  migrated ${moved}/${total}`);
        }
        console.log(`Done. Moved ${moved} record(s); skipped ${duplicates} duplicate(s).`);
        return { total, moved, duplicates, applied: true };
    } finally {
        await mongoose.disconnect();
    }
};

if (require.main === module) {
    run(parseArgs()).catch((err) => {
        console.error("Migration failed:", err.message);
        process.exit(1);
    });
}

module.exports = { run, migrateChunk };
