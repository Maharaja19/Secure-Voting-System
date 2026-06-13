const mongoose = require("mongoose");
const Student = require("../models/Student");
const Election = require("../models/Election");
const generateOtp = require("../utils/otpGenerator");
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");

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

// Create sample student data with photos
const createSampleStudentsWithPhotos = async () => {
  try {
    // Get the existing election
    const election = await Election.findOne();
    if (!election) {
      console.log("No election found!");
      return;
    }

    console.log(`Using election: ${election.name} (${election._id})`);
    console.log(`Allowed domain: ${election.allowedDomain}`);

    // Sample student data with photo filenames
    const studentsData = [
      { 
        Name: "Rajesh Kumar", 
        Email: "rajesh@gct.ac.in", 
        RollNo: "2024CS01",
        Phone: "9876543210",
        Image: "rajesh.jpg"
      },
      { 
        Name: "Priya Sharma", 
        Email: "priya@gct.ac.in", 
        RollNo: "2024CS02",
        Phone: "9876543211",
        Image: "priya.png"
      },
      { 
        Name: "Mohammed Ali", 
        Email: "ali@gct.ac.in", 
        RollNo: "2024CS03",
        Image: "mohammed.jpg"
      },
      { 
        Name: "Sarah Thomas", 
        Email: "sarah@gct.ac.in", 
        RollNo: "2024CS04",
        Phone: "9876543213",
        Image: "sarah.png"
      },
      { 
        Name: "Amit Patel", 
        Email: "amit@gct.ac.in", 
        RollNo: "2024CS05",
        Phone: "9876543214",
        Image: "amit.jpg"
      }
    ];

    let savedCount = 0;

    for (const studentData of studentsData) {
      const { Name, Email, RollNo, Phone, Image } = studentData;

      // Domain check
      const domain = Email.split("@")[1];
      if (domain !== election.allowedDomain) {
        console.log(`Skipping ${Email} - domain mismatch`);
        continue;
      }

      // Prevent duplicate student for same election
      const exists = await Student.findOne({
        email: Email,
        electionId: election._id
      });
      
      if (exists) {
        console.log(`Student ${Email} already exists for this election`);
        continue;
      }

      // Generate OTP
      const { otp, hashedOtp } = await generateOtp();

      // Create student record with photo information
      const student = await Student.create({
        name: Name,
        email: Email,
        rollNumber: RollNo,
        phone: Phone || null,
        photoUrl: Image ? `uploads/student-photos/${election._id}/${Image}` : null,
        photoUploaded: !!Image,
        otp: hashedOtp,
        otpUsed: false,
        hasVoted: false,
        electionId: election._id
      });

      console.log(`✓ Created student: ${Name} (${Email})${Image ? ` with photo: ${Image}` : ''}`);
      savedCount++;
    }

    console.log(`\n✅ Successfully created ${savedCount} students`);
    
    // Create photo upload directory
    const photoDir = path.join(__dirname, '..', 'uploads', 'student-photos', election._id.toString());
    if (!fs.existsSync(photoDir)) {
      fs.mkdirSync(photoDir, { recursive: true });
      console.log(`📁 Created photo directory: ${photoDir}`);
      console.log(`📝 Place student photos in this directory with matching filenames`);
    }

    console.log("\n📋 Next Steps:");
    console.log("1. Upload actual student photos to the directory shown above");
    console.log("2. Ensure photo filenames match the Image column in your Excel file");
    console.log("3. Photos should be JPG or PNG format, max 5MB each");
    console.log("4. Use recent, clear photos with good lighting\n");

  } catch (error) {
    console.error("Error creating sample students:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Database connection closed.");
  }
};

// Run the script
const run = async () => {
  await connectDB();
  await createSampleStudentsWithPhotos();
};

run();
