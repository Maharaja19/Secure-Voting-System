const mongoose = require("mongoose");
const Student = require("../models/Student");
const Election = require("../models/Election");
const Vote = require("../models/Vote");
const dotenv = require("dotenv");

dotenv.config();

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected");
  } catch (err) {
    console.error("MongoDB Connection Error:", err.message);
    process.exit(1);
  }
};

// Cast sample votes
const castSampleVotes = async () => {
  try {
    // Get the existing election
    const election = await Election.findOne();
    if (!election) {
      console.log("No election found!");
      return;
    }

    console.log(`Using election: ${election.name} (${election._id})`);

    // Get all students for this election
    const students = await Student.find({ electionId: election._id });
    if (students.length === 0) {
      console.log("No students found for this election!");
      return;
    }

    console.log(`Found ${students.length} students`);

    // Define vote distribution
    // We'll have students vote for different candidates
    const votesToCast = [
      { studentId: students[0]._id, post: "President", candidate: "Muthu Pavithra" },
      { studentId: students[1]._id, post: "President", candidate: "Muthu Pavithra" },
      { studentId: students[2]._id, post: "President", candidate: "Maharaja" },
      { studentId: students[3]._id, post: "President", candidate: "Muthu Pavithra" },
      { studentId: students[4]._id, post: "President", candidate: "Maharaja" }
    ];

    let voteCount = 0;

    for (const voteData of votesToCast) {
      const { studentId, post, candidate } = voteData;

      // Check if student has already voted
      const student = await Student.findById(studentId);
      if (student.hasVoted) {
        console.log(`Student ${student.name} has already voted`);
        continue;
      }

      // Check if election exists
      const electionDoc = await Election.findById(election._id);
      if (!electionDoc) {
        console.log("Election not found");
        continue;
      }

      // Validate post
      const postObj = electionDoc.posts.find(p => p.postName === post);
      if (!postObj) {
        console.log(`Invalid post: ${post}`);
        continue;
      }

      // Validate candidate
      const candidateObj = postObj.candidates.find(c => c.name === candidate);
      if (!candidateObj) {
        console.log(`Invalid candidate: ${candidate}`);
        continue;
      }

      // Create vote record
      await Vote.create({
        studentId,
        electionId: election._id,
        post,
        candidate,
        timestamp: new Date()
      });

      // Update vote count in election
      await Election.updateOne(
        {
          _id: election._id,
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

      // Mark student as having voted
      student.hasVoted = true;
      student.otpUsed = true;
      await student.save();

      console.log(`Vote cast by ${student.name} for ${candidate}`);
      voteCount++;
    }

    console.log(`Successfully cast ${voteCount} votes`);

    // Display final results
    const updatedElection = await Election.findById(election._id);
    console.log("\nFinal Election Results:");
    console.log("======================");
    updatedElection.posts.forEach(post => {
      console.log(`\n${post.postName}:`);
      post.candidates.forEach(candidate => {
        console.log(`  ${candidate.name}: ${candidate.votes} votes`);
      });
    });

  } catch (error) {
    console.error("Error casting sample votes:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Database connection closed.");
  }
};

// Run the script
const run = async () => {
  await connectDB();
  await castSampleVotes();
};

run();