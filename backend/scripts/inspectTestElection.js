const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    const db = mongoose.connection.db;
    const all = await db.collection("elections").find({}).toArray();
    console.log("All Elections in DB (Full Documents):");
    console.log(JSON.stringify(all, null, 2));

  } catch (error) {
    console.error("Error:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
