const mongoose = require("mongoose");
const Election = require("../models/Election");
const Faculty = require("../models/Faculty");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    // Find a faculty member
    let faculty = await Faculty.findOne({});
    if (!faculty) {
      // Create a dummy faculty if none exists
      faculty = await Faculty.create({
        name: "Test Faculty",
        email: "test.faculty@example.com",
        password: "password123",
        role: "faculty"
      });
      console.log("Created test faculty:", faculty._id);
    } else {
      console.log("Using existing faculty:", faculty._id, faculty.email);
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
      createdBy: faculty._id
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
