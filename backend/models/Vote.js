const mongoose = require("mongoose");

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
