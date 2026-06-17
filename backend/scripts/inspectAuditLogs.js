const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    const db = mongoose.connection.db;
    const logs = await db.collection("auditlogs").find({}).sort({ timestamp: -1 }).limit(50).toArray();
    console.log("Audit Logs (Last 50):");
    logs.forEach(log => {
      console.log(`- Time: ${log.timestamp?.toISOString() || log.timestamp}, User: ${log.userId}, Action: ${log.action}, ResourceId: ${log.resourceId}, ResourceType: ${log.resourceType}, IP: ${log.ipAddress}`);
    });

  } catch (error) {
    console.error("Error:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
