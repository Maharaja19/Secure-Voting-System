const mongoose = require("mongoose");
const Voter = require("../models/Voter");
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

    // Get all voters for this election
    const voters = await Voter.find({ electionId: election._id });
    if (voters.length === 0) {
      console.log("No voters found for this election!");
      return;
    }

    console.log(`Found ${voters.length} voters`);

    // Define vote distribution
    // We'll have voters vote for different candidates
    // Use the actual posts from the election
    const firstPost = election.posts[0].postName;
    const secondPost = election.posts[1].postName;
    const thirdPost = election.posts[2].postName;
    
    const votesToCast = [
      { voterId: voters[0]._id, post: firstPost, candidate: election.posts[0].candidates[0].name },
      { voterId: voters[1]._id, post: firstPost, candidate: election.posts[0].candidates[0].name },
      { voterId: voters[2]._id, post: secondPost, candidate: election.posts[1].candidates[0].name },
      { voterId: voters[3]._id, post: secondPost, candidate: election.posts[1].candidates[1].name },
      { voterId: voters[4]._id, post: thirdPost, candidate: election.posts[2].candidates[1].name }
    ];

    let voteCount = 0;

    for (const voteData of votesToCast) {
      const { voterId, post, candidate } = voteData;

      // Check if voter has already voted for this post
      const voter = await Voter.findById(voterId);
      if (voter.votes.get(post)) {
        console.log(`Voter ${voter.name} has already voted for post: ${post}`);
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
        voterId,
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

      // Mark voter as having voted for this post
      voter.votes.set(post, true);
      voter.otpUsed = true;
      voter.markModified('votes');
      await voter.save();

      console.log(`Vote cast by ${voter.name} for ${candidate}`);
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