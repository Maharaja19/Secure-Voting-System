const Election = require("../models/Election");
const Vote = require("../models/Vote");
const Student = require("../models/Student");
const generateReferralCode = require("../utils/referralCode");
const mongoose = require("mongoose");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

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
        console.error("Get Election By ID Error:", error);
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

        const election = await Election.create({
            name,
            posts,
            referralCode,
            allowedDomain,
            startTime,
            endTime,
            resultTime,
            createdBy
        });

        res.status(201).json({
            message: "Election created successfully",
            electionId: election._id,
            referralCode
        });

    } catch (error) {
        console.error("Create Election Error:", error);
        res.status(500).json({ message: "Server error while creating election" });
    }
};

// Single vote endpoint (kept for backward compatibility)
const vote = async (req, res) => {
    try {
        const { electionId, post, candidate } = req.body;
        const studentId = req.user.userId;

        // Debug logging for student lookup
        console.log("Student lookup - Searching for student:", {
            studentId: studentId
        });
        
        const student = await Student.findById(studentId);
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        
        console.log("Student lookup - Found student:", {
            studentId: student._id,
            studentName: student.name,
            votes: student.votes
        });

        // Check if student has already voted for this post
        if (student.votes.get(post)) {
            return res.status(403).json({ message: `You have already voted for the post: ${post}` });
        }

        // Debug logging for election lookup
        console.log("Election lookup - Searching for election:", {
            electionId: electionId
        });
        
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }
        
        console.log("Election lookup - Found election:", {
            electionId: election._id,
            electionName: election.name,
            posts: election.posts.map(p => ({
                postName: p.postName,
                candidateCount: p.candidates.length
            }))
        });

        // Debug logging to help identify post matching issues
        console.log("Post validation - Checking post:", {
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
        console.log("Candidate validation - Checking candidate:", {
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

        await Vote.create({
            studentId,
            electionId,
            post,
            candidate,
            timestamp: new Date()
        });

        await Election.updateOne(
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

        // Mark this post as voted for this student
        student.votes.set(post, true);
        // Only clear OTP after all votes are cast (handled in batch vote)
        await student.save();

        res.status(200).json({ message: "Vote cast successfully" });

    } catch (error) {
        console.error("Vote Error:", error);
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

        // Validate input
        if (!Array.isArray(votes) || votes.length === 0) {
            return res.status(400).json({ message: "At least one vote is required" });
        }

        // Get student
        const student = await Student.findById(studentId);
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Get election
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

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

                // Create vote record
                await Vote.create({
                    studentId,
                    electionId,
                    post,
                    candidate,
                    timestamp: new Date()
                });

                // Update election counts
                await Election.updateOne(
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

                // Mark this post as voted in the votes Map
                student.votes.set(post, true);
                results.push({ post, candidate, status: "success" });
                
            } catch (voteError) {
                console.error(`Error processing vote for post ${post}:`, voteError);
                errors.push(`Failed to vote for post ${post}: ${voteError.message}`);
            }
        }

        // Set election-level vote status ONLY after successful votes
        if (results.length > 0) {
            // Mark that student has voted in THIS election
            student.votes.set(electionId.toString(), true);
            // Clear OTP to prevent reuse
            student.otpUsed = true;
            student.plainOtp = null;
        }
        
        // Mark votes map as modified to ensure it's saved properly
        student.markModified('votes');
        await student.save();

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
        console.error("Batch Vote Error:", error);
        res.status(500).json({ message: "Server error during batch voting" });
    }
};

const getElectionStatus = async (req, res) => {
    try {
        const { electionId } = req.params;

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        const now = new Date();
        let status = "UPCOMING";

        if (now >= election.startTime && now <= election.endTime) {
            status = "ONGOING";
        } else if (now > election.endTime && now < election.resultTime) {
            status = "COMPLETED_WAITING_FOR_RESULTS";
        } else if (now >= election.resultTime) {
            status = "RESULT_PUBLISHED";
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
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            posts: safePosts
        });

    } catch (error) {
        console.error("Election Status Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const getResults = async (req, res) => {
    try {
        const { electionId } = req.params;

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        if (new Date() < election.resultTime) {
            return res.status(403).json({ message: "Results are not published yet" });
        }

        res.status(200).json({
            election: election.name,
            posts: election.posts,
            reportPath: election.reportPath,
            reportGenerated: election.reportGenerated
        });

    } catch (error) {
        console.error("Get Results Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

const getVotes = async (req, res) => {
    try {
        console.log("Fetching elections for user:", req.user.userId);
        // Mongoose handles string to ObjectId conversion automatically
        const elections = await Election.find({ createdBy: req.user.userId });
        console.log("Found", elections.length, "elections");
        res.status(200).json(elections);
    } catch (error) {
        console.error("Get Votes Error:", error);
        console.error("Error details:", {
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
        const now = new Date();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify election after voting has started" });
        }

        // Update the election timeline
        election.startTime = startDateTime;
        election.endTime = endDateTime;
        election.resultTime = resultDateTime;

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
        console.error("Update Election Timeline Error:", error);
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
        if (new Date() < election.resultTime) {
            return res.status(400).json({ message: "Results are not published yet" });
        }

        // Get total voters count
        const totalVoters = await Student.countDocuments({ electionId });
        
        // Get total votes cast
        const totalVotes = await Vote.countDocuments({ electionId });

        // Create PDF document
        const doc = new PDFDocument({
            margin: 50,
            size: 'A4'
        });

        // Set response headers for PDF
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=SecureCampusElection_Report_${election._id}.pdf`);

        // Pipe PDF to response
        doc.pipe(res);

        // Title
        doc.fontSize(20)
           .font('Helvetica-Bold')
           .text('Election Results Report', { align: 'center' });

        doc.moveDown();

        // Election details
        doc.fontSize(12)
           .font('Helvetica')
           .text(`Election Name: ${election.name}`);
        
        doc.text(`Created by: ${election.createdBy.name}`);
        
        doc.text(`Start Time: ${new Date(election.startTime).toLocaleString()}`);
        
        doc.text(`End Time: ${new Date(election.endTime).toLocaleString()}`);
        
        doc.text(`Result Published: ${new Date(election.resultTime).toLocaleString()}`);
        
        doc.text(`Report Generated: ${new Date().toLocaleString()}`);

        doc.moveDown();

        // Statistics
        doc.fontSize(14)
           .font('Helvetica-Bold')
           .text('Statistics');
        
        doc.moveDown();
        
        doc.fontSize(12)
           .font('Helvetica')
           .text(`Total Voters: ${totalVoters}`);
        
        doc.text(`Total Votes Cast: ${totalVotes}`);
        
        doc.text(`Voter Turnout: ${totalVoters > 0 ? ((totalVotes / totalVoters) * 100).toFixed(2) : '0.00'}%`);

        doc.moveDown();

        // Results by post
        doc.fontSize(14)
           .font('Helvetica-Bold')
           .text('Results by Post');
        
        doc.moveDown();

        // For each post
        election.posts.forEach((post, index) => {
            doc.fontSize(12)
               .font('Helvetica-Bold')
               .text(`${index + 1}. ${post.postName}`);
            
            doc.moveDown(0.5);
            
            // Sort candidates by votes (descending)
            const sortedCandidates = [...post.candidates].sort((a, b) => b.votes - a.votes);
            
            // For each candidate
            sortedCandidates.forEach((candidate, candIndex) => {
                doc.fontSize(10)
                   .font('Helvetica')
                   .text(`${candIndex + 1}. ${candidate.name}: ${candidate.votes} votes`);
            });
            
            // Winner (if there are candidates)
            if (sortedCandidates.length > 0) {
                const winner = sortedCandidates[0];
                doc.fontSize(10)
                   .font('Helvetica-Bold')
                   .text(`Winner: ${winner.name} (${winner.votes} votes)`);
            }
            
            doc.moveDown();
        });

        // Footer
        doc.moveDown(2);
        doc.fontSize(10)
           .font('Helvetica')
           .text('Generated by Secure Campus Voting System', { align: 'center' });

        // Finalize PDF
        doc.end();

    } catch (error) {
        console.error("Generate Report Error:", error);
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
        const now = new Date();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify posts after voting has started" });
        }

        // Update posts
        election.posts = posts;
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
        console.error("Update Election Posts Error:", error);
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
        const now = new Date();
        if (now >= election.startTime) {
            return res.status(403).json({ message: "Cannot modify election after voting has started" });
        }

        // Update fields if provided
        if (name) election.name = name;
        if (posts) election.posts = posts;
        
        if (startTime && endTime && resultTime) {
            const startDateTime = new Date(startTime);
            const endDateTime = new Date(endTime);
            const resultDateTime = new Date(resultTime);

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
        console.error("Update Election Error:", error);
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

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ message: "Election not found" });
        }

        // Get total registered voters
        const totalVoters = await Student.countDocuments({ electionId });
        
        // Get total votes cast (students who have voted in THIS election)
        const studentsWithVotes = await Student.find({ electionId });
        const votesCast = studentsWithVotes.filter(student => 
            student.votes?.get(electionId.toString()) === true
        ).length;
        
        // Calculate turnout percentage
        const turnoutPercentage = totalVoters > 0 
            ? ((votesCast / totalVoters) * 100).toFixed(2) 
            : 0;

        // Determine current election status
        const now = new Date();
        let status = "UPCOMING";
        if (now >= election.startTime && now <= election.endTime) {
            status = "ONGOING";
        } else if (now > election.endTime && now < election.resultTime) {
            status = "COMPLETED_WAITING_FOR_RESULTS";
        } else if (now >= election.resultTime) {
            status = "RESULT_PUBLISHED";
        }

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
        console.error("Get Live Stats Error:", error);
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
    getVotes,
    updateElectionTimeline,
    updateElectionPosts,
    updateElection,
    generateReport,
    getLiveStats
};