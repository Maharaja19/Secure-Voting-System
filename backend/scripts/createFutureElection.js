const mongoose = require("mongoose");
const Election = require("../models/Election");
const ElectionCommissioner = require("../models/ElectionCommissioner");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    // Find a commissioner member
    let commissioner = await ElectionCommissioner.findOne({});
    if (!commissioner) {
      // Create a dummy commissioner if none exists
      commissioner = await ElectionCommissioner.create({
        name: "Test Commissioner",
        email: "test.commissioner@example.com",
        password: "password123",
        role: "commissioner"
      });
      console.log("Created test commissioner:", commissioner._id);
    } else {
      console.log("Using existing commissioner:", commissioner._id, commissioner.email);
    }

    const now = new Date();
    const startTime = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 1 day future
    const endTime = new Date(now.getTime() + 48 * 60 * 60 * 1000);   // 2 days future
    const resultTime = new Date(now.getTime() + 72 * 60 * 60 * 1000); // 3 days future

    const referralCode = "TEST" + Math.floor(1000 + Math.random() * 9000);

    const election = await Election.create({
      name: "Future Forensic Test Election",
      posts: [
        {
          postName: "President",
          candidates: [
            { name: "Alice", votes: 0 },
            { name: "Bob", votes: 0 }
          ]
        }
      ],
      referralCode,
      allowedDomain: "example.com",
      startTime,
      endTime,
      resultTime,
      createdBy: commissioner._id
    });

    console.log("Created Election ID:", election._id);
    console.log("Election Details:", {
      name: election.name,
      startTime: election.startTime.toISOString(),
      endTime: election.endTime.toISOString(),
      resultTime: election.resultTime.toISOString(),
      reportGenerated: election.reportGenerated,
      resultsEmailSent: election.resultsEmailSent,
      reportPath: election.reportPath
    });

  } catch (error) {
    console.error("Error creating election:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
