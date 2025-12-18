const mongoose = require("mongoose");
require("dotenv").config();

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

// Function to display all collections and their data
const displayDatabase = async () => {
  try {
    // Get all collection names
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log("Available Collections:");
    console.log("=====================");
    
    for (const collection of collections) {
      console.log(`\nCollection: ${collection.name}`);
      console.log("-".repeat(20));
      
      // Get all documents in the collection
      const documents = await mongoose.connection.db.collection(collection.name).find({}).toArray();
      
      if (documents.length === 0) {
        console.log("No documents found.");
      } else {
        console.log(`Found ${documents.length} document(s):`);
        documents.forEach((doc, index) => {
          console.log(`\nDocument ${index + 1}:`);
          console.log(JSON.stringify(doc, null, 2));
        });
      }
    }
  } catch (error) {
    console.error("Error fetching database data:", error);
  } finally {
    await mongoose.connection.close();
    console.log("\nDatabase connection closed.");
  }
};

// Run the script
const run = async () => {
  await connectDB();
  await displayDatabase();
};

run();