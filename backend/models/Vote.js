const mongoose = require("mongoose");

/**
 * LEGACY — read-only. Pre-Phase-1 vote records linked voterId to candidate.
 * New votes are written as VoterParticipation + AnonymousBallot
 * (services/ballotService.js). Existing records are counted by tallyResults()
 * until scripts/migrateLegacyVotes.js moves them. Do not add new writers.
 */

const VoteSchema = new mongoose.Schema({
    voterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Voter",
        required: true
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
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true });

// 🔐 double safety: one vote per voter per post per election
VoteSchema.index({ voterId: 1, electionId: 1, post: 1 }, { unique: true });

module.exports = mongoose.model("Vote", VoteSchema);
