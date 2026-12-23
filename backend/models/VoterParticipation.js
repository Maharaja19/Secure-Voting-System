const mongoose = require("mongoose");

/**
 * VoterParticipation — records THAT a voter took part in a post of an election.
 * It never stores the candidate choice.
 *
 * The unique index is the authoritative one-vote-per-voter-per-post guard: it
 * is enforced by MongoDB inside the voting transaction, so concurrent or
 * replayed submissions cannot create a second participation (and therefore
 * cannot create a second ballot, which is written in the same transaction).
 *
 * No timestamps are stored beyond what the ObjectId implies, to minimise
 * timing data available for correlation with ballots.
 */
const VoterParticipationSchema = new mongoose.Schema({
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
    }
}, { versionKey: false });

VoterParticipationSchema.index({ voterId: 1, electionId: 1, post: 1 }, { unique: true });
VoterParticipationSchema.index({ electionId: 1 });

module.exports = mongoose.model("VoterParticipation", VoterParticipationSchema, "voter_participations");
