const mongoose = require("mongoose");
const path = require("path");
const { addVoter } = require("../controllers/voterController");
const Election = require("../models/Election");
const Student = require("../models/Student");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    console.log("Connecting to:", process.env.MONGO_URI);
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB, State:", mongoose.connection.readyState);

    // Find our test election
    const election = await Election.findOne({ name: "Future Forensic Test Election" });
    if (!election) {
      throw new Error("Future Forensic Test Election not found. Please create it first.");
    }
    console.log("Found Election ID:", election._id);

    // Mock request and response
    const req = {
      body: {
        electionId: election._id.toString(),
        name: "Forensic Voter",
        email: "forensic.voter@example.com",
        rollNumber: "FOR001",
        phone: "9876543210"
      },
      user: {
        userId: election.createdBy.toString()
      },
      ip: "127.0.0.1",
      headers: {}
    };

    const res = {
      statusCode: 200,
      status: function(code) {
        this.statusCode = code;
        return this;
      },
      json: function(data) {
        console.log("Response JSON:", this.statusCode, JSON.stringify(data, null, 2));
      }
    };

    console.log("Calling addVoter...");
    await addVoter(req, res);
    console.log("addVoter call completed.");

    // Retrieve election state after
    const updated = await Election.findById(election._id).lean();
    console.log("After addVoter, Election state is:", {
      name: updated.name,
      reportGenerated: updated.reportGenerated,
      reportPath: updated.reportPath,
      resultsEmailSent: updated.resultsEmailSent,
      status: updated.status || 'N/A'
    });

  } catch (error) {
    console.error("Execution error:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
