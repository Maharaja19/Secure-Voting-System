const logger = require("../utils/logger");
const Election = require("../models/Election");
const Voter = require("../models/Voter");
const generateReferralCode = require("../utils/referralCode");
const mongoose = require("mongoose");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const { getUTCNow, toUTC } = require("../utils/timeUtils");
const { getElectionStatus: getElectionStatusUtil } = require("../utils/electionStatus");
const { logAuditEvent } = require("../services/auditService");
const { emitVoteCast, emitBatchVoteCast } = require("../events/voteEvents");
const { buildPdfReport } = require("../utils/pdfGenerator");
const { castBallots, tallyResults, countVotesCast, BallotError } = require("../services/ballotService");

/*
 * Tally visibility (Phase 1, finding C2).
 * Per-candidate counts change with every ballot; exposing them while voting is
 * open lets anyone who can observe a voter's submission time infer that voter's
 * choice. Counts are therefore only returned:
 *   - to everyone, once results are published (RESULT_PUBLISHED);
 *   - to the owning commissioner, once voting has ended (COMPLETED or later).
 */
const OWNER_TALLY_STATUSES = new Set(['COMPLETED', 'RESULT_PUBLISHED']);

const postsWithoutTallies = (posts) => (posts || []).map((p) => ({
    _id: p._id,
    postName: p.postName,
    candidates: (p.candidates || []).map((c) => ({ _id: c._id, name: c.name }))
}));

const postsWithTallies = (posts) => (posts || []).map((p) => ({
    _id: p._id,
    postName: p.postName,
    candidates: (p.candidates || []).map((c) => ({ _id: c._id, name: c.name, votes: c.votes || 0 }))
}));

const getElectionById = async (req, res) => {
    try {
        const { electionId } = req.params;

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        res.status(200).json({
            _id: election._id,
            name: election.name,
            organization: election.organization || { name: "Secure Voting Platform", logo: "", website: "" },
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            allowedDomain: election.allowedDomain,
            // Public endpoint: never expose live counts before publication (C2).
            posts: getElectionStatusUtil(election) === 'RESULT_PUBLISHED'
                ? postsWithTallies(election.posts)
                : postsWithoutTallies(election.posts)
        });

    } catch (error) {
        logger.error("Get Election By ID Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const createElection = async (req, res) => {
    try {
        const { name, posts, allowedDomain, startTime, endTime, resultTime, organization, organizationName } = req.body;
        const createdBy = req.user.userId;

        if (!name || !posts || !allowedDomain || !startTime || !endTime || !resultTime) {
            return res.status(400).json({ message: "All election fields are required" });
        }

        if (new Date(startTime) >= new Date(endTime)) {
            return res.status(400).json({ message: "Start time must be before end time" });
        }

        if (new Date(endTime) >= new Date(resultTime)) {
            return res.status(400).json({ message: "Result time must be after end time" });
        }

        let orgData = { name: "Secure Voting Platform", logo: "", website: "" };
        if (organization) {
            if (typeof organization === 'string' && organization.trim()) {
                orgData.name = organization.trim();
            } else if (typeof organization === 'object') {
                if (organization.name && organization.name.trim()) orgData.name = organization.name.trim();
                if (organization.logo) orgData.logo = organization.logo.trim();
                if (organization.website) orgData.website = organization.website.trim();
            }
        } else if (organizationName && typeof organizationName === 'string' && organizationName.trim()) {
            orgData.name = organizationName.trim();
        }

        const domainPrefix = allowedDomain.split(".")[0].toUpperCase();
        const referralCode = generateReferralCode(domainPrefix);

        const formattedPosts = posts.map(post => ({
            postName: post.postName || post.name,
            candidates: post.candidates.map(candidate => ({
                name: typeof candidate === "string" ? candidate : candidate.name,
                votes: 0
            }))
        }));

        const election = await Election.create({
            name,
            organization: orgData,
            posts: formattedPosts,
            referralCode,
            allowedDomain,
            startTime: toUTC(startTime),
            endTime: toUTC(endTime),
            resultTime: toUTC(resultTime),
            createdBy
        });

        // Log the election creation event for audit trail
        logAuditEvent(createdBy, "commissioner", "election_create", election._id, "Election", req);

        res.status(201).json({
            message: "Election created successfully",
            electionId: election._id,
            referralCode,
            election
        });
        logger.debug("CREATE ELECTION");
        logger.debug("startTime raw:", startTime);
        logger.debug("endTime raw:", endTime);
        logger.debug("resultTime raw:", resultTime);

        logger.debug("start UTC:", new Date(startTime));
        logger.debug("end UTC:", new Date(endTime));
        logger.debug("result UTC:", new Date(resultTime));

        logger.debug("now UTC:", new Date());
    } catch (error) {
        logger.error("Create Election Error:", error);
        res.status(500).json({ message: "Server error while creating election" });
    }
};

// Single vote endpoint (kept for backward compatibility)
const vote = async (req, res) => {
    try {
        const { electionId, post, candidate } = req.body;
        const voterId = req.user.userId;

        // Get election first to check timing
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        const status = getElectionStatusUtil(election);

        if (status !== 'ACTIVE') {
            if (status === 'UPCOMING') {
                return res.status(403).json({ message: "Election has not started yet" });
            }
            return res.status(403).json({ message: "Election has ended" });
        }

        // Debug logging for voter lookup
        logger.debug("Voter lookup - Searching for voter:", {
            voterId: voterId
        });

        // Get voter - use the one from otpMiddleware if available
        let voter = req.voter;
        if (!voter) {
            // Fallback to fetching from database if not attached by middleware
            voter = await Voter.findById(voterId);
            if (!voter) {
                return res.status(404).json({ message: "Voter not found" });
            }
        }

        // Verify this voter is for the correct election
        if (voter.electionId.toString() !== electionId.toString()) {
            logger.error("Election ID mismatch", {
                requestElectionId: electionId,
                voterElectionId: voter.electionId
            });
            return res.status(403).json({ message: "Voter not authorized for this election" });
        }

        // Check if face verification is required and enabled
        const faceVerificationRequired = process.env.FACE_VERIFICATION_REQUIRED === 'true';

        if (faceVerificationRequired) {
            // FAIL CLOSED: When face verification is required, voters MUST have face encoding
            if (!voter.faceEncoding || voter.faceEncoding.length === 0) {
                return res.status(403).json({
                    message: "Face verification is mandatory for voting. Your face encoding is not registered. Please contact your Election Commissioner administrator.",
                    requiresFaceEncoding: true
                });
            }

            // Check if verified
            if (!voter.faceVerified) {
                return res.status(403).json({
                    message: "Face verification required before voting. Please complete face verification first.",
                    requiresFaceVerification: true
                });
            }

            // Check if face verification session has expired
            const now = getUTCNow();
            if (voter.faceVerificationExpiry && voter.faceVerificationExpiry < now) {
                // Reset face verification status
                voter.faceVerified = false;
                voter.faceVerificationExpiry = null;
                await voter.save();

                return res.status(403).json({
                    message: "Face verification session expired. Please verify again before voting.",
                    requiresFaceVerification: true,
                    sessionExpired: true
                });
            }
        }

        // Atomic, transactional recording (participation + anonymous ballot + tally).
        try {
            await castBallots({
                voter,
                election,
                selections: [{ post, candidate }],
                markElectionComplete: false
            });
        } catch (ballotError) {
            if (ballotError instanceof BallotError) {
                return res.status(ballotError.status).json({ message: ballotError.message, ...ballotError.extra });
            }
            throw ballotError;
        }

        // Event payload carries no voter identity and no candidate choice.
        emitVoteCast({ electionId, postCount: 1 });

        res.status(200).json({ message: "Vote cast successfully" });

    } catch (error) {
        logger.error("Vote Error:", error.message);
        res.status(500).json({ message: "Server error during voting" });
    }
};

/**
 * =========================
 * BATCH VOTE FOR MULTIPLE POSTS
 * =========================
 * Voter can vote for multiple posts with a single OTP validation
 */
const batchVote = async (req, res) => {
    try {
        const { electionId, votes } = req.body; // votes is an array of { post, candidate }
        const voterId = req.user.userId;

        // Get election first to check timing
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        const status = getElectionStatusUtil(election);

        if (status !== 'ACTIVE') {
            if (status === 'UPCOMING') {
                return res.status(403).json({ message: "Election has not started yet" });
            }
            return res.status(403).json({ message: "Election has ended" });
        }

        // Validate input
        if (!Array.isArray(votes) || votes.length === 0) {
            return res.status(400).json({ message: "At least one vote is required" });
        }

        // Get voter - use the one from otpMiddleware if available
        let voter = req.voter;
        if (!voter) {
            // Fallback to fetching from database if not attached by middleware
            voter = await Voter.findById(voterId);
            if (!voter) {
                return res.status(404).json({ message: "Voter not found" });
            }
        }

        // Verify this voter is for the correct election
        if (voter.electionId.toString() !== electionId.toString()) {
            logger.error("Election ID mismatch", {
                requestElectionId: electionId,
                voterElectionId: voter.electionId
            });
            return res.status(403).json({ message: "Voter not authorized for this election" });
        }

        // Check if face verification is required and enabled
        const faceVerificationRequired = process.env.FACE_VERIFICATION_REQUIRED === 'true';

        if (faceVerificationRequired) {
            // FAIL CLOSED: When face verification is required, voters MUST have face encoding
            if (!voter.faceEncoding || voter.faceEncoding.length === 0) {
                return res.status(403).json({
                    message: "Face verification is mandatory for voting. Your face encoding is not registered. Please contact your Election Commissioner administrator.",
                    requiresFaceEncoding: true
                });
            }

            // Check if verified
            if (!voter.faceVerified) {
                return res.status(403).json({
                    message: "Face verification required before voting. Please complete face verification first.",
                    requiresFaceVerification: true
                });
            }

            // Check if face verification session has expired
            const now = getUTCNow();
            if (voter.faceVerificationExpiry && voter.faceVerificationExpiry < now) {
                // Reset face verification status
                voter.faceVerified = false;
                voter.faceVerificationExpiry = null;
                await voter.save();

                return res.status(403).json({
                    message: "Face verification session expired. Please verify again before voting.",
                    requiresFaceVerification: true,
                    sessionExpired: true
                });
            }
        }

        // Check if voter has already voted in this election
        if (voter.votes.get(electionId.toString()) === true) {
            return res.status(403).json({ message: "You have already voted in this election" });
        }

        // All-or-nothing: the whole batch is validated first and then committed in
        // a single transaction. Any invalid entry or duplicate rejects the batch.
        let recorded;
        try {
            recorded = await castBallots({
                voter,
                election,
                selections: votes,
                markElectionComplete: true
            });
        } catch (ballotError) {
            if (ballotError instanceof BallotError) {
                const body = { message: ballotError.message, ...ballotError.extra };
                return res.status(ballotError.status).json(body);
            }
            throw ballotError;
        }

        // Event payload carries no voter identity and no candidate choices.
        emitBatchVoteCast({ electionId, postCount: recorded.posts.length });

        res.status(200).json({
            message: `${recorded.posts.length} vote(s) cast successfully`,
            successfulVotes: recorded.posts.map((post) => ({ post, status: "success" }))
        });

    } catch (error) {
        logger.error("Batch Vote Error:", error.message);
        res.status(500).json({ message: "Server error during batch voting" });
    }
};

const getElectionStatus = async (req, res) => {
    try {
        const { electionId } = req.params;

        // IMPORTANT: Query election by ID ONLY - no creator restriction
        // This allows both commissioner and voters (voters) to check election status
        // Authentication and authorization are handled by middleware (authMiddleware, roleCheck)
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        // Determine current election status dynamically
        const status = getElectionStatusUtil(election);



        const safePosts = election.posts.map(p => ({
            postName: p.postName,
            candidates: p.candidates.map(c => ({
                name: c.name,
                // Exclude votes
            }))
        }));

        res.status(200).json({
            electionName: election.name,
            status,
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            posts: safePosts
        });

    } catch (error) {
        logger.error("Election Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const getResults = async (req, res) => {
    try {
        const { electionId } = req.params;

        // Validate electionId format
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID" });
        }

        // IMPORTANT: Query election by ID ONLY - no creator restriction
        // This allows both commissioner and voters (voters) to view results
        // Authentication and authorization are handled by middleware (authMiddleware, roleCheck)
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        const status = getElectionStatusUtil(election);
        if (status !== 'RESULT_PUBLISHED') {
            return res.status(403).json({ message: "Results are not published yet" });
        }

        // Calculate voter statistics
        const totalVoters = await Voter.countDocuments({ electionId });
        const votesCast = await Voter.countDocuments({
            electionId,
            [`votes.${electionId}`]: true
        });
        const notVotedCount = totalVoters - votesCast;
        const turnoutPercentage = totalVoters > 0 ? parseFloat(((votesCast / totalVoters) * 100).toFixed(2)) : 0;

        // Calculate accurate results from Vote collection as source of truth
        const voteResults = await tallyResults(electionId);

        // Group vote results by post for easier processing
        const voteResultsByPost = {};
        voteResults.forEach(result => {
            if (!voteResultsByPost[result._id.post]) {
                voteResultsByPost[result._id.post] = [];
            }
            voteResultsByPost[result._id.post].push({
                name: result._id.candidate,
                votes: result.count
            });
        });

        // Update election posts with accurate vote counts from Vote collection
        const accuratePosts = election.posts.map(post => {
            const postVotes = voteResultsByPost[post.postName] || [];
            // Plain objects: spreading Mongoose subdocuments serialised internals
            // (__parentArray/_doc) instead of postName / candidate name.
            const updatedCandidates = post.candidates.map(candidate => {
                const voteData = postVotes.find(v => v.name === candidate.name);
                return {
                    _id: candidate._id,
                    name: candidate.name,
                    votes: voteData ? voteData.votes : 0
                };
            });
            return {
                _id: post._id,
                postName: post.postName,
                candidates: updatedCandidates
            };
        });

        // Results are published, so return them with safe data handling
        // Accessible to any authenticated user (commissioner or voter) after publication time
        res.status(200).json({
            election: election.name || "Unknown Election",
            posts: accuratePosts,
            reportGenerated: typeof election.reportGenerated === 'boolean' ? election.reportGenerated : false,
            voterStatistics: {
                totalVoters,
                votesCast,
                notVotedCount,
                turnoutPercentage
            }
        });

    } catch (error) {
        logger.error("Get Results Error:", error);
        res.status(500).json({ message: "Server error while fetching results" });
    }
};

// Public endpoint to get results after publication time
const getPublishedResults = async (req, res) => {
    try {
        const { electionId } = req.params;

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        // Determine current election status dynamically
        const status = getElectionStatusUtil(election);



        // Check if election status is RESULT_PUBLISHED
        // This ensures results are only accessible after proper completion
        if (status !== 'RESULT_PUBLISHED') {
            return res.status(403).json({ message: "Results are not published yet" });
        }

        // Calculate voter statistics
        const totalVoters = await Voter.countDocuments({ electionId });
        const votesCast = await Voter.countDocuments({
            electionId,
            [`votes.${electionId}`]: true
        });
        const notVotedCount = totalVoters - votesCast;
        const turnoutPercentage = totalVoters > 0 ? parseFloat(((votesCast / totalVoters) * 100).toFixed(2)) : 0;

        // Calculate accurate results from Vote collection as source of truth
        const voteResults = await tallyResults(electionId);

        // Group vote results by post for easier processing
        const voteResultsByPost = {};
        voteResults.forEach(result => {
            if (!voteResultsByPost[result._id.post]) {
                voteResultsByPost[result._id.post] = [];
            }
            voteResultsByPost[result._id.post].push({
                name: result._id.candidate,
                votes: result.count
            });
        });

        // Update election posts with accurate vote counts from Vote collection
        const accuratePosts = election.posts.map(post => {
            const postVotes = voteResultsByPost[post.postName] || [];
            // Plain objects: spreading Mongoose subdocuments serialised internals
            // (__parentArray/_doc) instead of postName / candidate name.
            const updatedCandidates = post.candidates.map(candidate => {
                const voteData = postVotes.find(v => v.name === candidate.name);
                return {
                    _id: candidate._id,
                    name: candidate.name,
                    votes: voteData ? voteData.votes : 0
                };
            });
            return {
                _id: post._id,
                postName: post.postName,
                candidates: updatedCandidates
            };
        });

        // Results are published, so return them (no authentication required after publication)
        res.status(200).json({
            election: election.name,
            posts: accuratePosts,
            reportGenerated: election.reportGenerated,
            voterStatistics: {
                totalVoters,
                votesCast,
                notVotedCount,
                turnoutPercentage
            }
        });

    } catch (error) {
        logger.error("Get Published Results Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// New function to get detailed election status with voter voting status
const getElectionStatusWithVotingStatus = async (req, res) => {
    try {
        const { electionId } = req.params;
        const voterId = req.user.userId; // Get from authenticated user

        // Get election and voter
        const [election, voter] = await Promise.all([
            Election.findById(electionId),
            Voter.findById(voterId)
        ]);

        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Verify voter belongs to this election
        if (voter.electionId.toString() !== electionId) {
            return res.status(403).json({ message: "Voter not authorized for this election" });
        }

        // Determine current election status dynamically
        const now = getUTCNow();
        const status = getElectionStatusUtil(election);



        // Check if voter has voted in this election
        const hasVoted = Array.from(voter.votes.values()).some(voted => voted === true);

        // Determine appropriate message based on election status and voting status
        let message = "";
        let canVote = false;
        let timeRemaining = null;

        switch (status) {
            case 'UPCOMING':
                // Calculate time until election starts
                const timeDiff = election.startTime - now;
                const minutes = Math.floor(timeDiff / 60000);
                const seconds = Math.floor((timeDiff % 60000) / 1000);
                timeRemaining = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                message = `Election not yet started. Wait for ${timeRemaining}`;
                break;

            case 'ACTIVE':
                if (hasVoted) {
                    message = "You have already voted";
                } else {
                    message = "Election is ACTIVE! Put your valid votes";
                    canVote = true;
                }
                break;

            case 'COMPLETED':
                if (hasVoted) {
                    message = "Election completed. You have already voted";
                } else {
                    message = "Sorry, election completed. You are missing";
                }
                break;

            case 'RESULT_PUBLISHED':
                message = "Result published already";
                break;

            default:
                message = "Unknown election status";
        }

        const safePosts = election.posts.map(p => ({
            postName: p.postName,
            candidates: p.candidates.map(c => ({
                name: c.name,
                // Exclude votes
            }))
        }));

        res.status(200).json({
            electionName: election.name,
            status,
            message,
            hasVoted,
            canVote,
            timeRemaining,
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            posts: safePosts
        });

    } catch (error) {
        logger.error("Get Election Status With Voting Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const getVotes = async (req, res) => {
    try {
        const commissionerId = req.user.userId;
        logger.debug("Fetching elections for user:", commissionerId);
        // Mongoose handles string to ObjectId conversion automatically
        const elections = await Election.find({ createdBy: commissionerId });
        logger.debug("Found", elections.length, "elections");
        // Owner sees counts only after voting has ended (C2).
        const safe = elections.map((e) => {
            const obj = e.toObject();
            const talliesVisible = OWNER_TALLY_STATUSES.has(getElectionStatusUtil(e));
            obj.posts = talliesVisible ? postsWithTallies(e.posts) : postsWithoutTallies(e.posts);
            obj.talliesVisible = talliesVisible;
            delete obj.reportPath; // reports are downloaded via the owner-only /report endpoint (H7)
            return obj;
        });
        res.status(200).json(safe);
    } catch (error) {
        logger.error("Get Votes Error:", error);
        logger.error("Error details:", {
            message: error.message,
            stack: error.stack,
            userId: req.user?.userId
        });
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * UPDATE ELECTION TIMELINE
 * =========================
 * Election Commissioner can modify election timeline before voting starts
 */
const updateElectionTimeline = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { startTime, endTime, resultTime } = req.body;
        const commissionerId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Validate required fields
        if (!startTime || !endTime || !resultTime) {
            return res.status(400).json({ message: "All timeline fields are required" });
        }

        // Check if times are valid dates
        const startDateTime = new Date(startTime);
        const endDateTime = new Date(endTime);
        const resultDateTime = new Date(resultTime);

        if (isNaN(startDateTime.getTime()) || isNaN(endDateTime.getTime()) || isNaN(resultDateTime.getTime())) {
            return res.status(400).json({ message: "Invalid date format provided" });
        }

        // Check time constraints
        if (startDateTime >= endDateTime) {
            return res.status(400).json({ message: "Start time must be before end time" });
        }

        if (endDateTime >= resultDateTime) {
            return res.status(400).json({ message: "Result time must be after end time" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: commissionerId
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Check if voting has already started
        const now = getUTCNow();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify election after voting has started" });
        }

        // Update the election timeline
        election.startTime = startDateTime;
        election.endTime = endDateTime;
        election.resultTime = resultDateTime;

        logger.debug("\n🚨 ELECTION SAVE DETECTED");
        logger.debug("FILE:", __filename);
        logger.debug("Stack Trace:", new Error().stack);
        logger.debug("SAVE: Update election timeline");
        logger.debug("===================================\n");

        await election.save();

        res.status(200).json({
            message: "Election timeline updated successfully",
            election: {
                _id: election._id,
                name: election.name,
                startTime: election.startTime,
                endTime: election.endTime,
                resultTime: election.resultTime
            }
        });

    } catch (error) {
        logger.error("Update Election Timeline Error:", error);
        res.status(500).json({ message: "Server error while updating election timeline" });
    }
};

/**
 * =========================
 * GENERATE ELECTION REPORT (PDF)
 * =========================
 * Generates a PDF report with election results
 */
const generateReport = async (req, res) => {
    try {
        const { electionId } = req.params;
        const commissionerId = req.user.userId;

        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        const election = await Election.findOne({
            _id: electionId,
            createdBy: commissionerId
        }).populate('createdBy', 'name');

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to access it" });
        }

        if (getUTCNow() < election.resultTime) {
            return res.status(400).json({ message: "Results are not published yet" });
        }

        const totalVoters = await Voter.countDocuments({ electionId });
        const totalVotes = await countVotesCast(electionId);
        const voters = await Voter.find({ electionId }).select('name rollNumber voterId email hasVoted votes');

        const voteResults = await tallyResults(electionId);

        const doc = new PDFDocument({
            margin: 50,
            size: 'A4',
            bufferPages: true
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=SecureVotingPlatform_Report_${election._id}.pdf`);

        doc.pipe(res);
        await buildPdfReport(doc, election, voters, totalVoters, totalVotes, voteResults);
        doc.end();

        logAuditEvent(commissionerId, "commissioner", "report_download", electionId, "Election", req);

    } catch (error) {
        logger.error("Generate Report Error:", error);
        res.status(500).json({ message: "Server error while generating report" });
    }
};

/**
 * =========================
 * UPDATE ELECTION POSTS AND CANDIDATES
 * =========================
 * Election Commissioner can modify posts and candidates before voting starts
 */
const updateElectionPosts = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { posts } = req.body;
        const commissionerId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Validate posts
        if (!posts || !Array.isArray(posts) || posts.length === 0) {
            return res.status(400).json({ message: "Posts array is required" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: commissionerId
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Check if voting has already started
        const now = getUTCNow();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify posts after voting has started" });
        }

        // Update posts
        election.posts = posts;

        logger.debug("\n🚨 ELECTION SAVE DETECTED");
        logger.debug("FILE:", __filename);
        logger.debug("Stack Trace:", new Error().stack);
        logger.debug("SAVE: Update election posts");
        logger.debug("===================================\n");

        await election.save();

        res.status(200).json({
            message: "Election posts updated successfully",
            election: {
                _id: election._id,
                name: election.name,
                posts: election.posts
            }
        });

    } catch (error) {
        logger.error("Update Election Posts Error:", error);
        res.status(500).json({ message: "Server error while updating election posts" });
    }
};

/**
 * =========================
 * UPDATE ENTIRE ELECTION
 * =========================
 * Election Commissioner can modify entire election before voting starts
 */
const updateElection = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { name, posts, startTime, endTime, resultTime } = req.body;
        const commissionerId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: commissionerId
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Check if voting has already started
        const now = getUTCNow();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify election after voting has started" });
        }

        // Update fields if provided
        if (name) election.name = name;
        if (posts) election.posts = posts;

        if (startTime && endTime && resultTime) {
            const startDateTime = toUTC(startTime);
            const endDateTime = toUTC(endTime);
            const resultDateTime = toUTC(resultTime);

            // Validate times
            if (startDateTime >= endDateTime) {
                return res.status(400).json({ message: "Start time must be before end time" });
            }
            if (endDateTime >= resultDateTime) {
                return res.status(400).json({ message: "Result time must be after end time" });
            }

            election.startTime = startDateTime;
            election.endTime = endDateTime;
            election.resultTime = resultDateTime;
        }

        logger.debug("\n🚨 ELECTION SAVE DETECTED");
        logger.debug("FILE:", __filename);
        logger.debug("Stack Trace:", new Error().stack);
        logger.debug("SAVE: Update election general fields");
        logger.debug("===================================\n");

        await election.save();

        res.status(200).json({
            message: "Election updated successfully",
            election: {
                _id: election._id,
                name: election.name,
                posts: election.posts,
                startTime: election.startTime,
                endTime: election.endTime,
                resultTime: election.resultTime
            }
        });

    } catch (error) {
        logger.error("Update Election Error:", error);
        res.status(500).json({ message: "Server error while updating election" });
    }
};

/**
 * =========================
 * GET LIVE ELECTION STATISTICS
 * =========================
 * Returns real-time voting statistics
 */
const getLiveStats = async (req, res) => {
    try {
        const { electionId } = req.params;
        const now = getUTCNow();

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        // M1: only the owning commissioner or a voter of THIS election may read
        // turnout. Others get the same 404 as a missing election.
        const { userId, role } = req.user || {};
        let allowed = false;
        if (role === 'commissioner') {
            allowed = String(election.createdBy) === String(userId);
        } else if (role === 'voter' && mongoose.Types.ObjectId.isValid(userId)) {
            allowed = Boolean(await Voter.exists({ _id: userId, electionId: election._id }));
        }
        if (!allowed) {
            return res.status(404).json({ message: "Election not found" });
        }

        // Get total registered voters
        const totalVoters = await Voter.countDocuments({ electionId });

        // Get total votes cast from Vote collection as source of truth
        const votesCast = await countVotesCast(electionId);

        // Calculate turnout percentage
        const turnoutPercentage = totalVoters > 0
            ? ((votesCast / totalVoters) * 100).toFixed(2)
            : 0;

        // Determine current election status dynamically
        const status = getElectionStatusUtil(election);



        res.status(200).json({
            electionName: election.name,
            status,
            totalVoters,
            votesCast,
            turnoutPercentage: parseFloat(turnoutPercentage),
            remainingVoters: totalVoters - votesCast,
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            currentTime: now
        });

    } catch (error) {
        logger.error("Get Live Stats Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * GET DETAILED ELECTION ANALYTICS
 * =========================
 * Returns comprehensive analytics including voter details and candidate performance
 */
const getDetailedAnalytics = async (req, res) => {
    try {
        const { electionId } = req.params;
        const commissionerId = req.user.userId;
        const now = getUTCNow();

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: commissionerId
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to access it" });
        }

        // Get all voters for this election
        const allVoters = await Voter.find({ electionId });

        // Calculate voter statistics
        const totalVoters = allVoters.length;
        // Get total votes cast from Vote collection as source of truth
        const votesCast = await countVotesCast(electionId);

        // Calculate turnout percentage
        const turnoutPercentage = totalVoters > 0
            ? ((votesCast / totalVoters) * 100).toFixed(2)
            : 0;

        // Calculate accurate results from Vote collection as source of truth
        const voteResults = await tallyResults(electionId);

        // Group vote results by post for easier processing
        const voteResultsByPost = {};
        voteResults.forEach(result => {
            if (!voteResultsByPost[result._id.post]) {
                voteResultsByPost[result._id.post] = [];
            }
            voteResultsByPost[result._id.post].push({
                name: result._id.candidate,
                votes: result.count
            });
        });

        // Calculate detailed vote statistics per post and candidate
        const talliesVisible = OWNER_TALLY_STATUSES.has(getElectionStatusUtil(election));
        const detailedResults = !talliesVisible
            ? postsWithoutTallies(election.posts)
            : election.posts.map(post => {
            const postVotes = voteResultsByPost[post.postName] || [];
            const updatedCandidates = post.candidates.map(candidate => {
                const voteData = postVotes.find(v => v.name === candidate.name);
                const voteCount = voteData ? voteData.votes : 0;
                return {
                    name: candidate.name,
                    votes: voteCount
                };
            });

            // Sort candidates by votes
            const sortedCandidates = [...updatedCandidates].sort((a, b) => b.votes - a.votes);

            return {
                postName: post.postName,
                totalVotes: sortedCandidates.reduce((sum, candidate) => sum + candidate.votes, 0),
                candidates: sortedCandidates.map(candidate => ({
                    name: candidate.name,
                    votes: candidate.votes,
                    percentage: votesCast > 0 ? ((candidate.votes / votesCast) * 100).toFixed(2) : '0.00'
                })),
                winner: sortedCandidates.length > 0 ? sortedCandidates[0] : null
            };
        });

        // Voter participation details
        const voterDetails = allVoters.map(voter => {
            const hasVoted = voter.votes?.get(electionId.toString()) === true;
            return {
                name: voter.name,
                rollNumber: voter.rollNumber,
                email: voter.email,
                hasVoted: hasVoted,
                otpUsed: voter.otpUsed,
                createdAt: voter.createdAt
            };
        });

        // Determine current election status dynamically
        const status = getElectionStatusUtil(election);



        res.status(200).json({
            electionName: election.name,
            status,
            electionDetails: {
                startTime: election.startTime,
                endTime: election.endTime,
                resultTime: election.resultTime,
                allowedDomain: election.allowedDomain,
                referralCode: election.referralCode
            },
            voterStatistics: {
                totalVoters,
                votesCast,
                turnoutPercentage: parseFloat(turnoutPercentage),
                notVotedCount: totalVoters - votesCast
            },
            detailedResults,
            talliesVisible,
            voterParticipation: voterDetails,
            reportGenerated: election.reportGenerated || false,
            currentTime: now
        });

    } catch (error) {
        logger.error("Get Detailed Analytics Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * PHASE 5: GET OTP STATUS
 * =========================
 * Returns remaining OTP validity for a voter.
 * GET /election/:electionId/otp-status
 * Auth: voter
 */
const getOtpStatus = async (req, res) => {
    try {
        const voterId = req.user.userId;

        // otpExpiry is select: false, so we must explicitly select it
        const voter = await Voter.findById(voterId).select('+otpExpiry +otpUsed');
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // If OTP is used or has no expiry, treat as expired
        if (voter.otpUsed || !voter.otpExpiry) {
            return res.status(200).json({ expired: true, remainingMs: 0 });
        }

        const now = getUTCNow();
        const remainingMs = voter.otpExpiry.getTime() - now.getTime();

        if (remainingMs <= 0) {
            return res.status(200).json({ expired: true, remainingMs: 0 });
        }

        return res.status(200).json({
            expired: false,
            remainingMs,
            otpExpiry: voter.otpExpiry.toISOString()
        });

    } catch (error) {
        logger.error("Get OTP Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * PHASE 6: GET FACE VERIFICATION STATUS
 * =========================
 * Returns remaining face verification session validity.
 * GET /election/:electionId/face-status
 * Auth: voter
 */
const getFaceStatus = async (req, res) => {
    try {
        const voterId = req.user.userId;

        const voter = await Voter.findById(voterId).select('+faceVerificationExpiry');
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        if (!voter.faceVerified) {
            return res.status(200).json({ faceVerified: false, remainingMs: 0 });
        }

        if (!voter.faceVerificationExpiry) {
            // Verified but no expiry set — session is valid indefinitely
            return res.status(200).json({ faceVerified: true, remainingMs: null, noExpiry: true });
        }

        const now = getUTCNow();
        const remainingMs = voter.faceVerificationExpiry.getTime() - now.getTime();

        if (remainingMs <= 0) {
            // Auto-reset on backend
            voter.faceVerified = false;
            voter.faceVerificationExpiry = null;
            await voter.save();
            return res.status(200).json({ faceVerified: false, expired: true, remainingMs: 0 });
        }

        return res.status(200).json({
            faceVerified: true,
            remainingMs,
            faceVerificationExpiry: voter.faceVerificationExpiry.toISOString()
        });

    } catch (error) {
        logger.error("Get Face Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    getElectionById,
    createElection,
    vote,
    batchVote,
    getElectionStatus,
    getResults,
    getPublishedResults,
    getVotes,
    updateElectionTimeline,
    updateElectionPosts,
    updateElection,
    generateReport,
    getLiveStats,
    getDetailedAnalytics,
    getElectionStatusWithVotingStatus,
    getOtpStatus,
    getFaceStatus
};