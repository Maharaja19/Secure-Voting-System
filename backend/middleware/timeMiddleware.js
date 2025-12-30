const Election = require("../models/Election");
const { getISTNow } = require("../utils/timeUtils");

const votingTimeMiddleware = async (req, res, next) => {
    try {
        const { electionId } = req.body;

        if (!electionId) {
            return res.status(400).json({ message: "Election ID is required" });
        }

        const election = await Election.findById(electionId);

        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        const now = getISTNow();

        if (now < election.startTime) {
            return res.status(403).json({ message: "Voting has not started" });
        }

        if (now > election.endTime) {
            return res.status(403).json({ message: "Voting has ended" });
        }

        next();
    } catch (error) {
        console.error("Voting Time Middleware Error:", error);
        res.status(500).json({ message: "Server error during voting time check" });
    }
};

module.exports = votingTimeMiddleware;
