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

        // Check if election is in the proper status for voting
        if (election.status !== 'LIVE') {
            if (now < election.startTime) {
                return res.status(403).json({ message: "Voting has not started" });
            }
            
            if (now > election.endTime) {
                return res.status(403).json({ message: "Voting has ended" });
            }
            
            // If election is not LIVE but times are valid, set status to LIVE
            if (now >= election.startTime && now <= election.endTime) {
                election.status = 'LIVE';
                await election.save();
            }
        }
        
        // Ensure voting is within valid time window
        if (now < election.startTime || now > election.endTime) {
            return res.status(403).json({ message: "Voting is not allowed at this time" });
        }

        next();
    } catch (error) {
        console.error("Voting Time Middleware Error:", error);
        res.status(500).json({ message: "Server error during voting time check" });
    }
};

module.exports = votingTimeMiddleware;
