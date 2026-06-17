const logger = require("../utils/logger");
const bcrypt = require("bcryptjs");
const Election = require("../models/Election");
const Vote = require("../models/Vote");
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
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            allowedDomain: election.allowedDomain,
            posts: election.posts
        });

    } catch (error) {
        logger.error("Get Election By ID Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const createElection = async (req, res) => {
    try {
        const { name, posts, allowedDomain, startTime, endTime, resultTime } = req.body;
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
            posts: formattedPosts,
            referralCode,
            allowedDomain,
            startTime: toUTC(startTime),
            endTime: toUTC(endTime),
            resultTime: toUTC(resultTime),
            createdBy
        });

        // Log the election creation event for audit trail
        logAuditEvent(createdBy, "faculty", "election_create", election._id, "Election", req);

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
        const studentId = req.user.userId;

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

        // Debug logging for student lookup
        logger.debug("Student lookup - Searching for student:", {
            studentId: studentId
        });

        // Get student - use the one from otpMiddleware if available
        let student = req.student;
        if (!student) {
            // Fallback to fetching from database if not attached by middleware
            student = await Voter.findById(studentId);
            if (!student) {
                return res.status(404).json({ message: "Student not found" });
            }
        }

        // Verify this student is for the correct election
        if (student.electionId.toString() !== electionId.toString()) {
            logger.error("Election ID mismatch", {
                requestElectionId: electionId,
                studentElectionId: student.electionId
            });
            return res.status(403).json({ message: "Student not authorized for this election" });
        }

        // Check if face verification is required and enabled
        const faceVerificationRequired = process.env.FACE_VERIFICATION_REQUIRED === 'true';

        if (faceVerificationRequired) {
            // FAIL CLOSED: When face verification is required, students MUST have face encoding
            if (!student.faceEncoding || student.faceEncoding.length === 0) {
                return res.status(403).json({
                    message: "Face verification is mandatory for voting. Your face encoding is not registered. Please contact your Election Commissioner administrator.",
                    requiresFaceEncoding: true
                });
            }

            // Check if verified
            if (!student.faceVerified) {
                return res.status(403).json({
                    message: "Face verification required before voting. Please complete face verification first.",
                    requiresFaceVerification: true
                });
            }

            // Check if face verification session has expired
            const now = getUTCNow();
            if (student.faceVerificationExpiry && student.faceVerificationExpiry < now) {
                // Reset face verification status
                student.faceVerified = false;
                student.faceVerificationExpiry = null;
                await student.save();

                return res.status(403).json({
                    message: "Face verification session expired. Please verify again before voting.",
                    requiresFaceVerification: true,
                    sessionExpired: true
                });
            }
        }

        logger.debug("Student lookup - Found student:", {
            studentId: student._id,
            studentName: student.name,
            votes: student.votes
        });

        // Check if student has already voted for this post
        if (student.votes.get(post)) {
            return res.status(403).json({ message: `You have already voted for the post: ${post}` });
        }

        logger.debug("Election lookup - Using previously fetched election:", {
            electionId: election._id,
            electionName: election.name,
            posts: election.posts.map(p => ({
                postName: p.postName,
                candidateCount: p.candidates.length
            }))
        });

        // Debug logging to help identify post matching issues
        logger.debug("Post validation - Checking post:", {
            requestedPost: post,
            availablePosts: election.posts.map(p => p.postName),
            matchFound: election.posts.some(p => p.postName === post)
        });

        const postObj = election.posts.find(p => p.postName === post);
        if (!postObj) {
            return res.status(400).json({
                message: "Invalid post",
                requestedPost: post,
                availablePosts: election.posts.map(p => p.postName)
            });
        }

        // Debug logging for candidate validation
        logger.debug("Candidate validation - Checking candidate:", {
            requestedCandidate: candidate,
            availableCandidates: postObj.candidates.map(c => c.name),
            matchFound: postObj.candidates.some(c => c.name === candidate)
        });

        const candidateObj = postObj.candidates.find(c => c.name === candidate);
        if (!candidateObj) {
            return res.status(400).json({
                message: "Invalid candidate",
                requestedCandidate: candidate,
                availableCandidates: postObj.candidates.map(c => c.name)
            });
        }

        let useFallback = false;
        // Use transaction for atomic operations
        const session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                logger.info(`Creating vote record for student ${studentId} in election ${electionId}, post: ${post}, candidate: ${candidate}`);

                // Create vote record in the votes collection
                const voteRecord = await Vote.create([{
                    studentId,
                    electionId,
                    post,
                    candidate,
                    timestamp: new Date()
                }], { session });

                logger.info(`Vote record created successfully: ${voteRecord[0]._id}`);

                // Update election counts
                logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                logger.debug("FILE:", __filename);
                logger.debug("Stack Trace:", new Error().stack);
                logger.debug("UPDATE: Increment candidate votes");
                logger.debug("===================================\n");

                const updateResult = await Election.updateOne(
                    {
                        _id: electionId,
                        "posts.postName": post,
                        "posts.candidates.name": candidate
                    },
                    {
                        $inc: { "posts.$[p].candidates.$[c].votes": 1 }
                    },
                    {
                        arrayFilters: [
                            { "p.postName": post },
                            { "c.name": candidate }
                        ]
                    },
                    { session }
                );

                logger.debug(`Election candidate vote count updated for ${post} - ${candidate}:`, updateResult);

                logger.debug(`Election update result:`, updateResult);

                // Mark this post as voted for this student
                student.votes.set(post, true);

                // Mark OTP as used to prevent reuse after first vote
                student.otpUsed = true;

                // Mark votes map as modified to ensure it's saved properly
                student.markModified('votes');

                const studentSaveResult = await student.save({ session });
                logger.info(`Student record updated successfully, voted posts:`, Array.from(student.votes.keys()));
            });

            logger.info('Transaction completed successfully');
        } catch (transactionError) {
            logger.error("Transaction failed for single voting:", transactionError);
            session.endSession();

            const isTransactionSupportError = transactionError.code === 20 ||
                (transactionError.message && (
                    transactionError.message.includes("Transaction numbers") ||
                    transactionError.message.includes("replica set") ||
                    transactionError.message.includes("standalone")
                ));

            if (isTransactionSupportError) {
                logger.debug("Transactions not supported by MongoDB server. Falling back to non-transactional vote execution.");
                useFallback = true;
            } else {
                // Check if it's a duplicate key error
                if (transactionError.code === 11000) {
                    logger.error("Duplicate vote attempt detected");
                    return res.status(400).json({
                        message: "You have already voted for this post",
                        error: "Duplicate vote detected"
                    });
                }
                return res.status(500).json({
                    message: "Transaction failed during voting",
                    error: transactionError.message
                });
            }
        }

        if (!useFallback) {
            session.endSession();
        } else {
            // Fallback block - without transaction session
            try {
                logger.info(`Creating vote record for student ${studentId} in election ${electionId}, post: ${post}, candidate: ${candidate} (fallback)`);

                // Create vote record in the votes collection
                const voteRecord = await Vote.create([{
                    studentId,
                    electionId,
                    post,
                    candidate,
                    timestamp: new Date()
                }]);

                logger.info(`Vote record created successfully: ${voteRecord[0]._id} (fallback)`);

                // Update election counts
                logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                logger.debug("FILE:", __filename);
                logger.debug("Stack Trace:", new Error().stack);
                logger.debug("UPDATE: Increment candidate votes (fallback)");
                logger.debug("===================================\n");

                const updateResult = await Election.updateOne(
                    {
                        _id: electionId,
                        "posts.postName": post,
                        "posts.candidates.name": candidate
                    },
                    {
                        $inc: { "posts.$[p].candidates.$[c].votes": 1 }
                    },
                    {
                        arrayFilters: [
                            { "p.postName": post },
                            { "c.name": candidate }
                        ]
                    }
                );

                logger.debug(`Election candidate vote count updated (fallback):`, updateResult);

                // Mark this post as voted for this student
                student.votes.set(post, true);

                // Mark OTP as used to prevent reuse after first vote
                student.otpUsed = true;

                // Mark votes map as modified to ensure it's saved properly
                student.markModified('votes');

                await student.save();
                logger.info(`Student record updated successfully (fallback), voted posts:`, Array.from(student.votes.keys()));
            } catch (fallbackError) {
                logger.error("Fallback voting failed:", fallbackError);
                if (fallbackError.code === 11000) {
                    return res.status(400).json({
                        message: "You have already voted for this post",
                        error: "Duplicate vote detected"
                    });
                }
                return res.status(500).json({
                    message: "Voting failed during fallback execution",
                    error: fallbackError.message
                });
            }
        }

        // Emit event for vote cast
        emitVoteCast({
            studentId,
            electionId,
            post,
            candidate,
            timestamp: new Date()
        });

        res.status(200).json({ message: "Vote cast successfully" });

    } catch (error) {
        logger.error("Vote Error:", error);
        res.status(500).json({ message: "Server error during voting" });
    }
};

/**
 * =========================
 * BATCH VOTE FOR MULTIPLE POSTS
 * =========================
 * Student can vote for multiple posts with a single OTP validation
 */
const batchVote = async (req, res) => {
    try {
        const { electionId, votes } = req.body; // votes is an array of { post, candidate }
        const studentId = req.user.userId;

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

        // Get student - use the one from otpMiddleware if available
        let student = req.student;
        if (!student) {
            // Fallback to fetching from database if not attached by middleware
            student = await Voter.findById(studentId);
            if (!student) {
                return res.status(404).json({ message: "Student not found" });
            }
        }

        // Verify this student is for the correct election
        if (student.electionId.toString() !== electionId.toString()) {
            logger.error("Election ID mismatch", {
                requestElectionId: electionId,
                studentElectionId: student.electionId
            });
            return res.status(403).json({ message: "Student not authorized for this election" });
        }

        // Check if face verification is required and enabled
        const faceVerificationRequired = process.env.FACE_VERIFICATION_REQUIRED === 'true';

        if (faceVerificationRequired) {
            // FAIL CLOSED: When face verification is required, students MUST have face encoding
            if (!student.faceEncoding || student.faceEncoding.length === 0) {
                return res.status(403).json({
                    message: "Face verification is mandatory for voting. Your face encoding is not registered. Please contact your Election Commissioner administrator.",
                    requiresFaceEncoding: true
                });
            }

            // Check if verified
            if (!student.faceVerified) {
                return res.status(403).json({
                    message: "Face verification required before voting. Please complete face verification first.",
                    requiresFaceVerification: true
                });
            }

            // Check if face verification session has expired
            const now = getUTCNow();
            if (student.faceVerificationExpiry && student.faceVerificationExpiry < now) {
                // Reset face verification status
                student.faceVerified = false;
                student.faceVerificationExpiry = null;
                await student.save();

                return res.status(403).json({
                    message: "Face verification session expired. Please verify again before voting.",
                    requiresFaceVerification: true,
                    sessionExpired: true
                });
            }
        }

        // Election already fetched above for timing check
        // Using the existing election variable

        // Check if student has already voted in this election
        if (student.votes.get(electionId.toString()) === true) {
            return res.status(403).json({ message: "You have already voted in this election" });
        }

        // Use transaction for atomic operations
        const session = await mongoose.startSession();
        let transactionSuccess = false;
        let useFallback = false;

        try {
            await session.withTransaction(async () => {
                // Process each vote
                const results = [];
                const errors = [];

                for (const vote of votes) {
                    const { post, candidate } = vote;

                    try {
                        // Check if student has already voted for this post
                        if (student.votes.get(post)) {
                            errors.push(`Already voted for post: ${post}`);
                            continue;
                        }

                        // Validate post exists
                        const postObj = election.posts.find(p => p.postName === post);
                        if (!postObj) {
                            errors.push(`Invalid post: ${post}`);
                            continue;
                        }

                        // Validate candidate exists
                        const candidateObj = postObj.candidates.find(c => c.name === candidate);
                        if (!candidateObj) {
                            errors.push(`Invalid candidate: ${candidate} for post: ${post}`);
                            continue;
                        }

                        // Create vote record in the votes collection
                        const voteRecord = await Vote.create([{
                            studentId,
                            electionId,
                            post,
                            candidate,
                            timestamp: new Date()
                        }], { session });

                        logger.info(`Batch vote record created for student ${studentId}, post: ${post}, candidate: ${candidate}`);

                        // Update election counts
                        logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                        logger.debug("FILE:", __filename);
                        logger.debug("Stack Trace:", new Error().stack);
                        logger.debug("UPDATE: Increment candidate votes (batch)");
                        logger.debug("===================================\n");

                        const updateResult = await Election.updateOne(
                            {
                                _id: electionId,
                                "posts.postName": post,
                                "posts.candidates.name": candidate
                            },
                            {
                                $inc: { "posts.$[p].candidates.$[c].votes": 1 }
                            },
                            {
                                arrayFilters: [
                                    { "p.postName": post },
                                    { "c.name": candidate }
                                ]
                            },
                            { session }
                        );

                        logger.debug(`Batch vote election candidate vote count updated for ${post} - ${candidate}:`, updateResult);

                        // Mark this post as voted in the votes Map
                        student.votes.set(post, true);
                        results.push({ post, candidate, status: "success" });

                    } catch (voteError) {
                        logger.error(`Error processing vote for post ${post}:`, voteError);
                        errors.push(`Failed to vote for post ${post}: ${voteError.message}`);
                    }
                }

                // Set election-level vote status ONLY after successful votes
                if (results.length > 0) {
                    logger.info(`Updating student record after ${results.length} successful votes`);

                    // Mark that student has voted in THIS election
                    student.votes.set(electionId.toString(), true);
                    // Mark OTP as used to prevent reuse
                    student.otpUsed = true;

                    // Mark votes map as modified to ensure it's saved properly
                    student.markModified('votes');
                    const studentSaveResult = await student.save({ session });

                    logger.info(`Student record updated successfully after batch vote, voted posts:`, Array.from(student.votes.keys()));
                }

                // If all votes failed, throw an error to rollback the transaction
                if (results.length === 0 && errors.length > 0) {
                    throw new Error(`All votes failed: ${errors.join(', ')}`);
                }

                // Set the results and errors for response
                req.voteResults = { results, errors };
                transactionSuccess = true;
            });
        } catch (transactionError) {
            logger.error("Transaction failed for batch voting:", transactionError);
            session.endSession();

            const isTransactionSupportError = transactionError.code === 20 ||
                (transactionError.message && (
                    transactionError.message.includes("Transaction numbers") ||
                    transactionError.message.includes("replica set") ||
                    transactionError.message.includes("standalone")
                ));

            if (isTransactionSupportError) {
                logger.debug("Transactions not supported by MongoDB server. Falling back to non-transactional batch vote execution.");
                useFallback = true;
            } else {
                // Check if it's a duplicate key error
                if (transactionError.code === 11000) {
                    logger.error("Duplicate vote attempt detected in batch voting");
                    return res.status(400).json({
                        message: "Duplicate vote detected - you may have already voted for one of these posts",
                        error: "Duplicate vote detected"
                    });
                }

                // Check if it's the error we threw for all votes failing
                if (transactionError.message.includes("All votes failed")) {
                    return res.status(400).json({
                        message: "All votes failed",
                        errors: req.voteResults ? req.voteResults.errors : [transactionError.message]
                    });
                }

                return res.status(500).json({
                    message: "Transaction failed during voting",
                    error: transactionError.message
                });
            }
        }

        if (!useFallback) {
            session.endSession();
        } else {
            // Fallback block - without transaction session
            try {
                // Process each vote
                const results = [];
                const errors = [];

                for (const vote of votes) {
                    const { post, candidate } = vote;

                    try {
                        // Check if student has already voted for this post
                        if (student.votes.get(post)) {
                            errors.push(`Already voted for post: ${post}`);
                            continue;
                        }

                        // Validate post exists
                        const postObj = election.posts.find(p => p.postName === post);
                        if (!postObj) {
                            errors.push(`Invalid post: ${post}`);
                            continue;
                        }

                        // Validate candidate exists
                        const candidateObj = postObj.candidates.find(c => c.name === candidate);
                        if (!candidateObj) {
                            errors.push(`Invalid candidate: ${candidate} for post: ${post}`);
                            continue;
                        }

                        // Create vote record in the votes collection (no session)
                        const voteRecord = await Vote.create([{
                            studentId,
                            electionId,
                            post,
                            candidate,
                            timestamp: new Date()
                        }]);

                        logger.info(`Batch vote record created (fallback) for student ${studentId}, post: ${post}, candidate: ${candidate}`);

                        // Update election counts (no session)
                        logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                        logger.debug("FILE:", __filename);
                        logger.debug("Stack Trace:", new Error().stack);
                        logger.debug("UPDATE: Increment candidate votes (batch fallback)");
                        logger.debug("===================================\n");

                        const updateResult = await Election.updateOne(
                            {
                                _id: electionId,
                                "posts.postName": post,
                                "posts.candidates.name": candidate
                            },
                            {
                                $inc: { "posts.$[p].candidates.$[c].votes": 1 }
                            },
                            {
                                arrayFilters: [
                                    { "p.postName": post },
                                    { "c.name": candidate }
                                ]
                            }
                        );

                        logger.debug(`Batch vote election candidate vote count updated (fallback) for ${post} - ${candidate}:`, updateResult);

                        // Mark this post as voted in the votes Map
                        student.votes.set(post, true);
                        results.push({ post, candidate, status: "success" });

                    } catch (voteError) {
                        logger.error(`Error processing vote for post ${post} (fallback):`, voteError);
                        errors.push(`Failed to vote for post ${post}: ${voteError.message}`);
                    }
                }

                // Set election-level vote status ONLY after successful votes
                if (results.length > 0) {
                    logger.info(`Updating student record after ${results.length} successful votes (fallback)`);

                    // Mark that student has voted in THIS election
                    student.votes.set(electionId.toString(), true);
                    // Mark OTP as used to prevent reuse
                    student.otpUsed = true;

                    // Mark votes map as modified to ensure it's saved properly
                    student.markModified('votes');
                    await student.save();

                    logger.info(`Student record updated successfully after batch vote (fallback), voted posts:`, Array.from(student.votes.keys()));
                }

                // If all votes failed, throw an error
                if (results.length === 0 && errors.length > 0) {
                    return res.status(400).json({
                        message: "All votes failed",
                        errors
                    });
                }

                req.voteResults = { results, errors };
                transactionSuccess = true;
            } catch (fallbackError) {
                logger.error("Fallback batch voting failed:", fallbackError);
                if (fallbackError.code === 11000) {
                    return res.status(400).json({
                        message: "Duplicate vote detected - you may have already voted for one of these posts",
                        error: "Duplicate vote detected"
                    });
                }
                return res.status(500).json({
                    message: "Voting failed during fallback batch execution",
                    error: fallbackError.message
                });
            }
        }

        const { results, errors } = req.voteResults || { results: [], errors: [] };

        // Emit event for batch vote cast
        if (results.length > 0) {
            emitBatchVoteCast({
                studentId,
                electionId,
                votes,
                timestamp: new Date()
            });
        }

        // Return results
        if (results.length === 0 && errors.length > 0) {
            return res.status(400).json({
                message: "All votes failed",
                errors
            });
        }

        const response = {
            message: `${results.length} vote(s) cast successfully`,
            successfulVotes: results
        };

        if (errors.length > 0) {
            response.warnings = errors;
        }

        res.status(200).json(response);

    } catch (error) {
        logger.error("Batch Vote Error:", error);
        res.status(500).json({ message: "Server error during batch voting" });
    }
};

const getElectionStatus = async (req, res) => {
    try {
        const { electionId } = req.params;

        // IMPORTANT: Query election by ID ONLY - no creator restriction
        // This allows both faculty and students (voters) to check election status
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
        // This allows both faculty and students (voters) to view results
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
        const voteResults = await Vote.aggregate([
            { $match: { electionId: new mongoose.Types.ObjectId(electionId) } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } },
            { $sort: { "_id.post": 1, count: -1 } }
        ]);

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
            const updatedCandidates = post.candidates.map(candidate => {
                const voteData = postVotes.find(v => v.name === candidate.name);
                return {
                    ...candidate,
                    votes: voteData ? voteData.votes : 0
                };
            });
            return {
                ...post,
                candidates: updatedCandidates
            };
        });

        // Results are published, so return them with safe data handling
        // Accessible to any authenticated user (faculty or student) after publication time
        res.status(200).json({
            election: election.name || "Unknown Election",
            posts: accuratePosts,
            reportPath: election.reportPath || null,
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
        const voteResults = await Vote.aggregate([
            { $match: { electionId: new mongoose.Types.ObjectId(electionId) } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } },
            { $sort: { "_id.post": 1, count: -1 } }
        ]);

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
            const updatedCandidates = post.candidates.map(candidate => {
                const voteData = postVotes.find(v => v.name === candidate.name);
                return {
                    ...candidate,
                    votes: voteData ? voteData.votes : 0
                };
            });
            return {
                ...post,
                candidates: updatedCandidates
            };
        });

        // Results are published, so return them (no authentication required after publication)
        res.status(200).json({
            election: election.name,
            posts: accuratePosts,
            reportPath: election.reportPath,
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

// New function to get detailed election status with student voting status
const getElectionStatusWithVotingStatus = async (req, res) => {
    try {
        const { electionId } = req.params;
        const studentId = req.user.userId; // Get from authenticated user

        // Get election and student
        const [election, student] = await Promise.all([
            Election.findById(electionId),
            Voter.findById(studentId)
        ]);

        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Verify student belongs to this election
        if (student.electionId.toString() !== electionId) {
            return res.status(403).json({ message: "Student not authorized for this election" });
        }

        // Determine current election status dynamically
        const now = getUTCNow();
        const status = getElectionStatusUtil(election);



        // Check if student has voted in this election
        const hasVoted = Array.from(student.votes.values()).some(voted => voted === true);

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
        const facultyId = req.user.userId;
        logger.debug("Fetching elections for user:", facultyId);
        // Mongoose handles string to ObjectId conversion automatically
        const elections = await Election.find({ createdBy: facultyId });
        logger.debug("Found", elections.length, "elections");
        res.status(200).json(elections);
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
 * Faculty can modify election timeline before voting starts
 */
const updateElectionTimeline = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { startTime, endTime, resultTime } = req.body;
        const facultyId = req.user.userId;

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
            createdBy: facultyId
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
        const facultyId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: facultyId
        }).populate('createdBy', 'name');

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to access it" });
        }

        // Check if results are published
        if (getUTCNow() < election.resultTime) {
            return res.status(400).json({ message: "Results are not published yet" });
        }

        // Get total voters count
        const totalVoters = await Voter.countDocuments({ electionId });

        // Get total votes cast
        const totalVotes = await Vote.countDocuments({ electionId });

        // Create PDF document with professional margins
        const doc = new PDFDocument({
            margin: 50,
            size: 'A4'
        });

        // Set response headers for PDF
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=SecureCampusElection_Report_${election._id}.pdf`);

        // Pipe PDF to response
        doc.pipe(res);

        // ============================================
        // 1. COVER / HEADER SECTION
        // ============================================
        doc.fontSize(18)
            .font('Helvetica-Bold')
            .fillColor('#1e293b')
            .text('Secure Campus Voting System', { align: 'center' });

        doc.moveDown(0.5);

        doc.fontSize(22)
            .font('Helvetica-Bold')
            .fillColor('#0f172a')
            .text('Official Election Result Report', { align: 'center' });

        doc.moveDown(1);

        // Horizontal divider line
        doc.moveTo(50, doc.y)
            .lineTo(545, doc.y)
            .strokeColor('#cbd5e1')
            .lineWidth(1)
            .stroke();

        doc.moveDown(1.5);

        // Election name and code
        doc.fontSize(16)
            .font('Helvetica-Bold')
            .fillColor('#1e293b')
            .text(election.name, { align: 'center' });

        doc.moveDown(0.3);

        doc.fontSize(11)
            .font('Helvetica')
            .fillColor('#64748b')
            .text(`Election Code: ${election.referralCode}`, { align: 'center' });

        doc.moveDown(0.5);

        doc.fontSize(9)
            .font('Helvetica')
            .fillColor('#94a3b8')
            .text(`Report Generated: ${new Date().toLocaleString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            })}`, { align: 'center' });

        doc.moveDown(2);

        // ============================================
        // 2. ELECTION SUMMARY SECTION
        // ============================================
        doc.fontSize(14)
            .font('Helvetica-Bold')
            .fillColor('#1e293b')
            .text('Election Summary', { align: 'left' });

        doc.moveDown(0.8);

        // Summary box with light background
        const summaryStartY = doc.y;
        const summaryBoxHeight = 140;

        // Draw light background box
        doc.rect(50, summaryStartY, 495, summaryBoxHeight)
            .fillColor('#f8fafc')
            .fill()
            .strokeColor('#e2e8f0')
            .lineWidth(0.5)
            .stroke();

        // Summary content
        const summaryLeft = 60;
        const summaryRight = 300;
        let summaryY = summaryStartY + 15;
        const lineHeight = 18;

        doc.fontSize(10)
            .font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Election Name:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(election.name, summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Election Code:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(election.referralCode, summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Start Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(new Date(election.startTime).toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }), summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('End Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(new Date(election.endTime).toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }), summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Result Publication Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(new Date(election.resultTime).toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }), summaryRight, summaryY);
        summaryY += lineHeight;

        const turnout = totalVoters > 0 ? ((totalVotes / totalVoters) * 100).toFixed(2) : '0.00';

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Total Eligible Voters:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(totalVoters.toString(), summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Total Votes Cast:', summaryLeft, summaryY);
        doc.font('Helvetica')
            .fillColor('#1e293b')
            .text(totalVotes.toString(), summaryRight, summaryY);
        summaryY += lineHeight;

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Turnout Percentage:', summaryLeft, summaryY);
        doc.font('Helvetica-Bold')
            .fillColor('#059669')
            .text(`${turnout}%`, summaryRight, summaryY);

        doc.y = summaryStartY + summaryBoxHeight + 20;

        // ============================================
        // 3. RESULTS BY POSITION (MOST IMPORTANT)
        // ============================================
        doc.fontSize(14)
            .font('Helvetica-Bold')
            .fillColor('#1e293b')
            .text('Results by Position', { align: 'left' });

        doc.moveDown(1);

        // For each post
        election.posts.forEach((post, index) => {
            // Check if we need a new page
            if (doc.y > 700) {
                doc.addPage();
            }

            // Post name as section heading
            doc.fontSize(13)
                .font('Helvetica-Bold')
                .fillColor('#1e293b')
                .text(`${index + 1}. ${post.postName}`);

            doc.moveDown(0.8);

            // Sort candidates by votes (descending)
            const sortedCandidates = [...post.candidates].sort((a, b) => b.votes - a.votes);

            // Winner section - highlighted
            if (sortedCandidates.length > 0 && sortedCandidates[0].votes > 0) {
                const winner = sortedCandidates[0];

                // Winner box with highlight
                const winnerBoxY = doc.y;
                doc.rect(50, winnerBoxY, 495, 35)
                    .fillColor('#f0fdf4')
                    .fill()
                    .strokeColor('#86efac')
                    .lineWidth(1.5)
                    .stroke();

                doc.fontSize(12)
                    .font('Helvetica-Bold')
                    .fillColor('#059669')
                    .text('✓ WINNER', 60, winnerBoxY + 10);

                doc.fontSize(14)
                    .font('Helvetica-Bold')
                    .fillColor('#1e293b')
                    .text(winner.name, 60, winnerBoxY + 25);

                doc.fontSize(11)
                    .font('Helvetica')
                    .fillColor('#64748b')
                    .text(`${winner.votes} votes`, 450, winnerBoxY + 25);

                doc.y = winnerBoxY + 45;
                doc.moveDown(0.5);
            }

            // Vote breakdown table
            if (sortedCandidates.length > 1) {
                doc.fontSize(10)
                    .font('Helvetica-Bold')
                    .fillColor('#475569')
                    .text('Vote Breakdown:', 60);

                doc.moveDown(0.3);

                // Table header
                const tableStartY = doc.y;
                doc.fontSize(9)
                    .font('Helvetica-Bold')
                    .fillColor('#64748b')
                    .text('Candidate Name', 60, tableStartY);
                doc.text('Votes Received', 450, tableStartY);

                // Table line
                doc.moveTo(60, tableStartY + 12)
                    .lineTo(545, tableStartY + 12)
                    .strokeColor('#e2e8f0')
                    .lineWidth(0.5)
                    .stroke();

                doc.y = tableStartY + 15;

                // Table rows
                sortedCandidates.forEach((candidate, candIndex) => {
                    if (doc.y > 750) {
                        doc.addPage();
                        doc.y = 50;
                    }

                    doc.fontSize(9)
                        .font('Helvetica')
                        .fillColor('#1e293b')
                        .text(candidate.name, 60, doc.y);
                    doc.text(candidate.votes.toString(), 450, doc.y);
                    doc.y += 15;
                });

                doc.moveDown(0.5);
            }

            // Total votes for this post
            const totalPostVotes = sortedCandidates.reduce((sum, c) => sum + c.votes, 0);
            doc.fontSize(9)
                .font('Helvetica-Bold')
                .fillColor('#64748b')
                .text(`Total Votes for this Position: ${totalPostVotes}`, { align: 'right' });

            doc.moveDown(1.5);
        });

        // ============================================
        // 4. STATISTICS & INSIGHTS SECTION
        // ============================================
        if (doc.y > 650) {
            doc.addPage();
        }

        doc.moveDown(1);
        doc.fontSize(14)
            .font('Helvetica-Bold')
            .fillColor('#1e293b')
            .text('Statistics & Insights', { align: 'left' });

        doc.moveDown(0.8);

        const statsBoxY = doc.y;
        doc.rect(50, statsBoxY, 495, 80)
            .fillColor('#f8fafc')
            .fill()
            .strokeColor('#e2e8f0')
            .lineWidth(0.5)
            .stroke();

        const statsY = statsBoxY + 15;
        doc.fontSize(10)
            .font('Helvetica-Bold')
            .fillColor('#475569')
            .text(`Total Number of Posts: ${election.posts.length}`, 60, statsY);

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text(`Contested Positions: ${election.posts.filter(p => p.candidates.length > 1).length}`, 60, statsY + 18);

        doc.font('Helvetica-Bold')
            .fillColor('#475569')
            .text(`Overall Participation: ${turnout}%`, 60, statsY + 36);

        doc.font('Helvetica')
            .fillColor('#64748b')
            .text('All votes were securely recorded and verified.', 60, statsY + 54);

        doc.y = statsBoxY + 100;

        // ============================================
        // 5. VOTER DETAILS SECTION (if needed)
        // ============================================
        // Get detailed voter information
        const allVoters = await Voter.find({ electionId });

        if (allVoters.length > 0) {
            if (doc.y > 600) {
                doc.addPage();
            }

            doc.moveDown(1);
            doc.fontSize(14)
                .font('Helvetica-Bold')
                .fillColor('#1e293b')
                .text('Voter Participation Details', { align: 'left' });

            doc.moveDown(0.8);

            // Voter statistics box
            const voterStatsBoxY = doc.y;
            doc.rect(50, voterStatsBoxY, 495, 60)
                .fillColor('#f8fafc')
                .fill()
                .strokeColor('#e2e8f0')
                .lineWidth(0.5)
                .stroke();

            const voterStatsY = voterStatsBoxY + 15;

            // Find voters who actually voted
            const votedVoters = allVoters.filter(voter => voter.votes?.get(electionId.toString()) === true);

            doc.fontSize(10)
                .font('Helvetica-Bold')
                .fillColor('#475569')
                .text(`Total Registered Voters: ${allVoters.length}`, 60, voterStatsY);

            doc.font('Helvetica-Bold')
                .fillColor('#475569')
                .text(`Voters Who Cast Votes: ${votedVoters.length}`, 60, voterStatsY + 18);

            doc.font('Helvetica-Bold')
                .fillColor('#475569')
                .text(`Voters Who Did Not Vote: ${allVoters.length - votedVoters.length}`, 60, voterStatsY + 36);

            doc.y = voterStatsBoxY + 70;

            // Detailed voter list (first 50 to avoid overly large PDF)
            if (allVoters.length > 0) {
                doc.moveDown(0.5);
                doc.fontSize(11)
                    .font('Helvetica-Bold')
                    .fillColor('#1e293b')
                    .text('Voter Participation List (First 50):');

                doc.moveDown(0.5);

                // Table header
                const voterTableStartY = doc.y;
                doc.fontSize(9)
                    .font('Helvetica-Bold')
                    .fillColor('#64748b')
                    .text('#', 60, voterTableStartY);
                doc.text('Name', 80, voterTableStartY);
                doc.text('Roll Number', 200, voterTableStartY);
                doc.text('Email', 320, voterTableStartY);
                doc.text('Status', 480, voterTableStartY);

                // Table line
                doc.moveTo(60, voterTableStartY + 12)
                    .lineTo(545, voterTableStartY + 12)
                    .strokeColor('#e2e8f0')
                    .lineWidth(0.5)
                    .stroke();

                doc.y = voterTableStartY + 15;

                // Limit to first 50 voters to keep PDF reasonable
                const votersToShow = allVoters.slice(0, 50);
                votersToShow.forEach((voter, idx) => {
                    if (doc.y > 750) {
                        doc.addPage();
                        doc.y = 50;
                    }

                    const hasVoted = voter.votes?.get(electionId.toString()) === true;
                    doc.fontSize(8)
                        .font('Helvetica')
                        .fillColor('#1e293b')
                        .text((idx + 1).toString(), 60, doc.y);
                    doc.text(voter.name || 'N/A', 80, doc.y);
                    doc.text(voter.rollNumber || 'N/A', 200, doc.y);
                    doc.text(voter.email || 'N/A', 320, doc.y);
                    doc.font('Helvetica-Bold')
                        .fillColor(hasVoted ? '#059669' : '#dc2626')
                        .text(hasVoted ? 'Voted' : 'Did Not Vote', 480, doc.y);
                    doc.y += 12;
                });

                if (allVoters.length > 50) {
                    doc.moveDown(0.5);
                    doc.fontSize(9)
                        .font('Helvetica')
                        .fillColor('#64748b')
                        .text(`... and ${allVoters.length - 50} more voters`, { align: 'center' });
                }
            }
        }

        // ============================================
        // 6. FOOTER SECTION
        // ============================================
        doc.moveDown(2);

        // Divider line
        doc.moveTo(50, doc.y)
            .lineTo(545, doc.y)
            .strokeColor('#cbd5e1')
            .lineWidth(1)
            .stroke();

        doc.moveDown(1);

        doc.fontSize(9)
            .font('Helvetica')
            .fillColor('#64748b')
            .text('This is a system-generated official election report.', { align: 'center' });

        doc.moveDown(0.3);

        doc.fontSize(9)
            .font('Helvetica')
            .fillColor('#64748b')
            .text('All votes were securely recorded and verified.', { align: 'center' });

        doc.moveDown(0.3);

        doc.fontSize(9)
            .font('Helvetica-Bold')
            .fillColor('#475569')
            .text('Generated by: Secure Campus Voting System', { align: 'center' });

        // Finalize PDF
        doc.end();

        // Log the report generation event for audit trail
        logAuditEvent(facultyId, "faculty", "report_download", electionId, "Election", req);

    } catch (error) {
        logger.error("Generate Report Error:", error);
        res.status(500).json({ message: "Server error while generating report" });
    }
};

/**
 * =========================
 * UPDATE ELECTION POSTS AND CANDIDATES
 * =========================
 * Faculty can modify posts and candidates before voting starts
 */
const updateElectionPosts = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { posts } = req.body;
        const facultyId = req.user.userId;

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
            createdBy: facultyId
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
 * Faculty can modify entire election before voting starts
 */
const updateElection = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { name, posts, startTime, endTime, resultTime } = req.body;
        const facultyId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: facultyId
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

        // Get total registered voters
        const totalVoters = await Voter.countDocuments({ electionId });

        // Get total votes cast from Vote collection as source of truth
        const votesCast = await Vote.countDocuments({ electionId });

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
        const facultyId = req.user.userId;
        const now = getUTCNow();

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Find the election
        const election = await Election.findOne({
            _id: electionId,
            createdBy: facultyId
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to access it" });
        }

        // Get all voters for this election
        const allVoters = await Voter.find({ electionId });

        // Calculate voter statistics
        const totalVoters = allVoters.length;
        // Get total votes cast from Vote collection as source of truth
        const votesCast = await Vote.countDocuments({ electionId });

        // Calculate turnout percentage
        const turnoutPercentage = totalVoters > 0
            ? ((votesCast / totalVoters) * 100).toFixed(2)
            : 0;

        // Calculate accurate results from Vote collection as source of truth
        const voteResults = await Vote.aggregate([
            { $match: { electionId: new mongoose.Types.ObjectId(electionId) } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } },
            { $sort: { "_id.post": 1, count: -1 } }
        ]);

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
        const detailedResults = election.posts.map(post => {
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
            voterParticipation: voterDetails,
            reportPath: election.reportPath || null,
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
 * Returns remaining OTP validity for a student.
 * GET /election/:electionId/otp-status
 * Auth: student
 */
const getOtpStatus = async (req, res) => {
    try {
        const studentId = req.user.userId;

        // otpExpiry is select: false, so we must explicitly select it
        const student = await Voter.findById(studentId).select('+otpExpiry +otpUsed');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // If OTP is used or has no expiry, treat as expired
        if (student.otpUsed || !student.otpExpiry) {
            return res.status(200).json({ expired: true, remainingMs: 0 });
        }

        const now = getUTCNow();
        const remainingMs = student.otpExpiry.getTime() - now.getTime();

        if (remainingMs <= 0) {
            return res.status(200).json({ expired: true, remainingMs: 0 });
        }

        return res.status(200).json({
            expired: false,
            remainingMs,
            otpExpiry: student.otpExpiry.toISOString()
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
 * Auth: student
 */
const getFaceStatus = async (req, res) => {
    try {
        const studentId = req.user.userId;

        const student = await Voter.findById(studentId).select('+faceVerificationExpiry');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        if (!student.faceVerified) {
            return res.status(200).json({ faceVerified: false, remainingMs: 0 });
        }

        if (!student.faceVerificationExpiry) {
            // Verified but no expiry set — session is valid indefinitely
            return res.status(200).json({ faceVerified: true, remainingMs: null, noExpiry: true });
        }

        const now = getUTCNow();
        const remainingMs = student.faceVerificationExpiry.getTime() - now.getTime();

        if (remainingMs <= 0) {
            // Auto-reset on backend
            student.faceVerified = false;
            student.faceVerificationExpiry = null;
            await student.save();
            return res.status(200).json({ faceVerified: false, expired: true, remainingMs: 0 });
        }

        return res.status(200).json({
            faceVerified: true,
            remainingMs,
            faceVerificationExpiry: student.faceVerificationExpiry.toISOString()
        });

    } catch (error) {
        logger.error("Get Face Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * PHASE 6: VERIFY OTP ONLY
 * =========================
 * Compares the entered OTP against the student's stored OTP using bcrypt.
 * POST /api/election/verify-otp
 * Auth: student
 */
const verifyOtpOnly = async (req, res) => {
    try {
        const { otp, electionId } = req.body;
        const studentId = req.user.userId;

        if (!otp || !electionId) {
            return res.status(400).json({ message: "OTP and electionId are required" });
        }

        // Fetch student with OTP fields
        const student = await Voter.findOne({
            _id: studentId,
            electionId
        }).select('+otp +otpExpiry +otpUsed');

        if (!student) {
            return res.status(404).json({ message: "Student not found for this election" });
        }

        if (student.otpUsed) {
            return res.status(403).json({ message: "OTP already used" });
        }

        const now = getUTCNow();
        if (student.otpExpiry && now > student.otpExpiry) {
            return res.status(403).json({ message: "OTP has expired. Please request a new one by logging in again." });
        }

        if (!student.otp) {
            return res.status(400).json({ message: "OTP not found for this student" });
        }

        const otpString = String(otp).trim();
        if (!/^\d{6}$/.test(otpString)) {
            return res.status(400).json({ message: "Invalid OTP format. OTP must be 6 digits" });
        }

        const isValid = await bcrypt.compare(otpString, student.otp);

        if (!isValid) {
            return res.status(412).json({ message: "Invalid OTP" });
        }

        return res.status(200).json({
            message: "OTP verified successfully",
            valid: true
        });

    } catch (error) {
        logger.error("Verify OTP Error:", error);
        res.status(500).json({ message: "Server error during OTP verification" });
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
    getFaceStatus,
    verifyOtpOnly
};