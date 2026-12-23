const Voter = require("../models/Voter");
const Election = require("../models/Election");
const mongoose = require("mongoose");
const generateOtp = require("../utils/otpGenerator");
const { sendRegistrationEmail } = require("../utils/emailService");

/**
 * =========================
 * GET ALL VOTERS FOR AN ELECTION
 * =========================
 */
const getVoters = async (req, res) => {
    try {
        const { electionId } = req.params;
        const { search } = req.query;
        const commissionerId = req.user.userId;

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Check if election exists and belongs to commissioner
        const election = await Election.findOne({ 
            _id: electionId, 
            createdBy: commissionerId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to view it" });
        }

        // Build query
        let query = { electionId };
        
        // Add search filter if provided
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { rollNumber: { $regex: search, $options: 'i' } }
            ];
        }

        // Get voters
        const voters = await Voter.find(query)
            .select('-otp')
            .sort({ createdAt: -1 });

        // Transform voters to include hasVoted field for this specific election
        const transformedVoters = voters.map(voter => {
            // CRITICAL: Check if voter has voted in THIS election using votes Map
            const hasVoted = voter.votes?.get(electionId.toString()) === true;
            
            return {
                _id: voter._id,
                name: voter.name,
                email: voter.email,
                rollNumber: voter.rollNumber,
                phone: voter.phone,
                hasVoted: hasVoted,
                otpUsed: voter.otpUsed,
                createdAt: voter.createdAt,
                updatedAt: voter.updatedAt
            };
        });

        res.status(200).json({
            message: "Voters fetched successfully",
            voters: transformedVoters
        });

    } catch (error) {
        console.error("Get Voters Error:", error);
        res.status(500).json({ message: "Server error while fetching voters" });
    }
};

/**
 * =========================
 * ADD A NEW VOTER
 * =========================
 */
const addVoter = async (req, res) => {
    try {
        const { electionId, name, email, rollNumber, phone } = req.body;
        const commissionerId = req.user.userId;

        // Validate required fields
        if (!electionId || !name || !email || !rollNumber || !phone) {
            return res.status(400).json({ message: "All fields are required: electionId, name, email, rollNumber, phone" });
        }

        // Validate electionId
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }

        // Check if election exists and belongs to commissioner
        const election = await Election.findOne({ 
            _id: electionId, 
            createdBy: commissionerId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Domain check
        const domain = email.trim().split("@")[1];
        if (domain !== election.allowedDomain) {
            return res.status(400).json({ 
                message: `Email domain (@${domain}) does not match the election's allowed domain (@${election.allowedDomain})` 
            });
        }

        // Check if voter already exists for this election
        const existingVoter = await Voter.findOne({ 
            email: email.trim().toLowerCase(), 
            electionId 
        });

        if (existingVoter) {
            return res.status(400).json({ message: "Voter with this email already exists for this election" });
        }

        // Generate OTP for the new voter
        const { otp, hashedOtp } = await generateOtp();
        
        // Create new voter
        const voter = await Voter.create({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            rollNumber: rollNumber.trim(),
            phone: phone ? phone.trim() : null,
            photoUrl: null,
            photoUploaded: false,
            faceRegistered: false,
            faceVerified: false,
            electionId,
            otp: hashedOtp,
            otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        });

        // Prepare election details for registration email
        const electionDetails = {
            name: election.name,
            startTime: election.startTime,
            endTime: election.endTime,
            resultTime: election.resultTime,
            allowedDomain: election.allowedDomain,
            posts: election.posts
        };

        // Send registration email with referral code
        try {
            await sendRegistrationEmail(voter.email, election.referralCode, voter.name, electionDetails);
        } catch (emailError) {
            console.error(`Failed to send registration email for voter ${voter._id}:`, emailError.message);
        }

        res.status(201).json({
            message: "Voter added successfully and registration email sent",
            voter: {
                _id: voter._id,
                name: voter.name,
                email: voter.email,
                rollNumber: voter.rollNumber,
                phone: voter.phone,
                hasVoted: false,
                otpUsed: voter.otpUsed
            }
        });

    } catch (error) {
        console.error("Add Voter Error:", error);
        res.status(500).json({ message: "Server error while adding voter" });
    }
};

/**
 * =========================
 * UPDATE A VOTER
 * =========================
 */
const updateVoter = async (req, res) => {
    try {
        const { voterId } = req.params;
        const { name, email, rollNumber } = req.body;
        const commissionerId = req.user.userId;

        // Validate voterId
        if (!mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(400).json({ message: "Invalid voter ID format" });
        }

        // Validate required fields
        if (!name || !email || !rollNumber) {
            return res.status(400).json({ message: "All fields are required: name, email, rollNumber" });
        }

        // Find the voter
        const voter = await Voter.findById(voterId);
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if election exists and belongs to commissioner
        const election = await Election.findOne({ 
            _id: voter.electionId, 
            createdBy: commissionerId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Check if another voter with same email exists for this election
        if (email !== voter.email) {
            const existingVoter = await Voter.findOne({ 
                email, 
                electionId: voter.electionId 
            });

            if (existingVoter) {
                return res.status(400).json({ message: "Another voter with this email already exists for this election" });
            }
        }

        // Update voter
        voter.name = name;
        voter.email = email;
        voter.rollNumber = rollNumber;

        await voter.save();

        res.status(200).json({
            message: "Voter updated successfully",
            voter: {
                _id: voter._id,
                name: voter.name,
                email: voter.email,
                rollNumber: voter.rollNumber,
                hasVoted: voter.votes?.get(voter.electionId.toString()) === true,
                otpUsed: voter.otpUsed
            }
        });

    } catch (error) {
        console.error("Update Voter Error:", error);
        res.status(500).json({ message: "Server error while updating voter" });
    }
};

/**
 * =========================
 * DELETE A VOTER
 * =========================
 */
const deleteVoter = async (req, res) => {
    try {
        const { voterId } = req.params;
        const commissionerId = req.user.userId;

        // Validate voterId
        if (!mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(400).json({ message: "Invalid voter ID format" });
        }

        // Find the voter
        const voter = await Voter.findById(voterId);
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if election exists and belongs to commissioner
        const election = await Election.findOne({ 
            _id: voter.electionId, 
            createdBy: commissionerId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission to modify it" });
        }

        // Delete voter
        await Voter.findByIdAndDelete(voterId);

        res.status(200).json({
            message: "Voter deleted successfully"
        });

    } catch (error) {
        console.error("Delete Voter Error:", error);
        res.status(500).json({ message: "Server error while deleting voter" });
    }
};

/**
 * =========================
 * DELETE MULTIPLE VOTERS
 * =========================
 */
const deleteVoters = async (req, res) => {
    try {
        const { voterIds } = req.body;
        const commissionerId = req.user.userId;

        // Validate voterIds
        if (!Array.isArray(voterIds) || voterIds.length === 0) {
            return res.status(400).json({ message: "voterIds must be a non-empty array" });
        }

        // Validate each voterId
        for (const voterId of voterIds) {
            if (!mongoose.Types.ObjectId.isValid(voterId)) {
                return res.status(400).json({ message: `Invalid voter ID format: ${voterId}` });
            }
        }

        // Find voters and check permissions
        const voters = await Voter.find({
            _id: { $in: voterIds }
        });

        // Check if all voters exist
        if (voters.length !== voterIds.length) {
            return res.status(404).json({ message: "One or more voters not found" });
        }

        // Get unique election IDs
        const electionIds = [...new Set(voters.map(voter => voter.electionId))];

        // Check if all elections belong to commissioner
        const elections = await Election.find({
            _id: { $in: electionIds },
            createdBy: commissionerId
        });

        if (elections.length !== electionIds.length) {
            return res.status(404).json({ message: "One or more elections not found or you don't have permission to modify them" });
        }

        // Delete voters
        await Voter.deleteMany({ _id: { $in: voterIds } });

        res.status(200).json({
            message: `${voterIds.length} voter(s) deleted successfully`
        });

    } catch (error) {
        console.error("Delete Voters Error:", error);
        res.status(500).json({ message: "Server error while deleting voters" });
    }
};

module.exports = {
    getVoters,
    addVoter,
    updateVoter,
    deleteVoter,
    deleteVoters
};