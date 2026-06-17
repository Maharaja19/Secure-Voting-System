/**
 * Election Status Check Middleware
 * Ensures voting is only allowed when election status is LIVE
 */

const checkElectionStatus = (req, res, next) => {
    const election = req.election; // Assumes election is attached by previous middleware
    
    if (!election) {
        return next(); // No election, skip check
    }

    // Check status field (defense-in-depth)
    if (election.status !== 'LIVE') {
        return res.status(403).json({
            message: `Election is ${election.status}. Voting is not allowed at this time.`,
            electionStatus: election.status
        });
    }

    next();
};

module.exports = { checkElectionStatus };
