const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI not defined in environment variables");
    }

    console.log("Connecting to:", process.env.MONGO_URI);
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected");

    const db = mongoose.connection.db;

    // Check collection info before running command
    const collections = await db.listCollections({ name: "elections" }).toArray();
    console.log("Current Elections Collection Options:", JSON.stringify(collections[0]?.options || {}, null, 2));

    console.log("Modifying collection validation rules...");
    // Update elections collection to turn off validation or clear the validator
    const result = await db.command({
      collMod: "elections",
      validator: {},
      validationLevel: "off"
    });

    console.log("collMod command output:", JSON.stringify(result, null, 2));

    // Verify after running command
    const collectionsAfter = await db.listCollections({ name: "elections" }).toArray();
    console.log("Updated Elections Collection Options:", JSON.stringify(collectionsAfter[0]?.options || {}, null, 2));

    console.log("✓ MongoDB elections collection validator removed successfully.");
  } catch (error) {
    console.error("Migration failed:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
