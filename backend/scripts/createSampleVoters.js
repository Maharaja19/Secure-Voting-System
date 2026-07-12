const mongoose = require("mongoose");
const Voter = require("../models/Voter");
const Election = require("../models/Election");
const generateOtp = require("../utils/otpGenerator");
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

// Create sample voter data
const createSampleVoters = async () => {
  try {
    // Get the existing election
    const election = await Election.findOne();
    if (!election) {
      console.log("No election found!");
      return;
    }

    console.log(`Using election: ${election.name} (${election._id})`);
    console.log(`Allowed domain: ${election.allowedDomain}`);

    // Sample voter data
    const votersData = [
      { Name: "John Doe", Email: "john@gct.ac.in", RollNo: "CS101" },
      { Name: "Jane Smith", Email: "jane@gct.ac.in", RollNo: "CS102" },
      { Name: "Bob Johnson", Email: "bob@gct.ac.in", RollNo: "CS103" },
      { Name: "Alice Brown", Email: "alice@gct.ac.in", RollNo: "CS104" },
      { Name: "Charlie Wilson", Email: "charlie@gct.ac.in", RollNo: "CS105" }
    ];

    let savedCount = 0;

    for (const voterData of votersData) {
      const { Name, Email, RollNo } = voterData;

      // Domain check
      const domain = Email.split("@")[1];
      if (domain !== election.allowedDomain) {
        console.log(`Skipping ${Email} - domain mismatch`);
        continue;
      }

      // Prevent duplicate voter for same election
      const exists = await Voter.findOne({
        email: Email,
        electionId: election._id
      });
      
      if (exists) {
        console.log(`Voter ${Email} already exists for this election`);
        continue;
      }

      // Generate OTP
      const { otp, hashedOtp } = await generateOtp();

      // Create voter record
      const voter = await Voter.create({
        name: Name,
        email: Email,
        rollNumber: RollNo,
        otp: hashedOtp,
        otpUsed: false,
        hasVoted: false,
        electionId: election._id
      });

      console.log(`Created voter: ${Name} (${Email}) with OTP: ${otp}`);
      savedCount++;
    }

    console.log(`Successfully created ${savedCount} voters`);
  } catch (error) {
    console.error("Error creating sample voters:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Database connection closed.");
  }
};

// Run the script
const run = async () => {
  await connectDB();
  await createSampleVoters();
};

run();
