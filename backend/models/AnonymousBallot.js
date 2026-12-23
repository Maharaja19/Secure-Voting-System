const mongoose = require("mongoose");
const crypto = require("crypto");

/**
 * AnonymousBallot — one candidate choice for one post. It contains NO voter
 * identity, NO timestamps and NO sequential/time-derived identifier:
 *
 *   _id        random UUIDv4 (not an ObjectId, which would embed creation time)
 *   electionId / post / candidate
 *
 * The collection is CLUSTERED on _id, so documents are physically ordered by
 * the random _id rather than by insertion order. A normal collection would let
 * anyone with read access correlate ballots with participations by natural
 * (insertion) order.
 *
 * IMPORTANT — what this does NOT guarantee: the backend process sees voter
 * identity and choice together at submission time, and the participation and
 * ballot are committed in the same transaction (visible together in the
 * replica-set oplog and in point-in-time backups). Operators/DB administrators
 * with oplog or backup access can therefore still link them. See
 * docs/security/ballot-privacy-architecture.md.
 */
const AnonymousBallotSchema = new mongoose.Schema({
    _id: {
        type: String,
        default: () => crypto.randomUUID()
    },
    electionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Election",
        required: true
    },
    post: {
        type: String,
        required: true
    },
    candidate: {
        type: String,
        required: true
    }
}, {
    versionKey: false,
    timestamps: false,
    clusteredIndex: { key: { _id: 1 }, unique: true, name: "ballot_random_id_clustered" }
});

AnonymousBallotSchema.index({ electionId: 1, post: 1, candidate: 1 });

module.exports = mongoose.model("AnonymousBallot", AnonymousBallotSchema, "anonymous_ballots");
