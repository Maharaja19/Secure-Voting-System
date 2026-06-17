const mongoose = require("mongoose");
const dotenv = require("dotenv");
const { addVoter } = require("./backend/controllers/voterController");
const Election = require("./backend/models/Election");
const Student = require("./backend/models/Student");

dotenv.config({ path: "c:/Users/mmaha/Projects/Voting-System/backend/.env" });

async function run() {
    await mongoose.connect(process.env.MONGO_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true
    });
    console.log("Connected to MongoDB");

    // 1. Delete all elections and students
    await Election.deleteMany({});
    await Student.deleteMany({});
    console.log("Deleted all elections and students");

    // 2. Create one election
    const now = new Date();
    const election = await Election.create({
        name: "Test Election",
        posts: [{ postName: "President", candidates: [{ name: "Alice" }] }],
        referralCode: "TEST-123",
        allowedDomain: "example.com",
        startTime: new Date(now.getTime() + 1000 * 60 * 60), // 1 hour from now
        endTime: new Date(now.getTime() + 1000 * 60 * 60 * 2), // 2 hours from now
        resultTime: new Date(now.getTime() + 1000 * 60 * 60 * 3), // 3 hours from now
        createdBy: new mongoose.Types.ObjectId()
    });
    console.log("Created election:", election._id);
    
    // Check state before
    const docBefore = await Election.findById(election._id).lean();
    console.log("Before import:", {
        reportGenerated: docBefore.reportGenerated,
        resultsEmailSent: docBefore.resultsEmailSent,
        status: docBefore.status
    });

    // Mock req, res for addVoter
    const req = {
        body: {
            electionId: election._id.toString(),
            name: "John Doe",
            email: "john@example.com",
            rollNumber: "12345",
            phone: "1234567890"
        },
        user: {
            userId: election.createdBy
        }
    };

    const res = {
        status: function(code) {
            this.statusCode = code;
            return this;
        },
        json: function(data) {
            console.log("Response:", this.statusCode, data);
        }
    };

    // 4. Import voter manually
    await addVoter(req, res);

    // 5. Check state after
    const docAfter = await Election.findById(election._id).lean();
    console.log("After import:", {
        reportGenerated: docAfter.reportGenerated,
        resultsEmailSent: docAfter.resultsEmailSent,
        status: docAfter.status
    });

    await mongoose.disconnect();
}

run().catch(console.error);