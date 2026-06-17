const mongoose = require("mongoose");
require("dotenv").config({ path: "c:/Users/mmaha/Projects/Voting-System/backend/.env" });

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected");

    const admin = mongoose.connection.db.admin();
    const dbsInfo = await admin.listDatabases();
    console.log("Databases on cluster:");
    console.log(JSON.stringify(dbsInfo, null, 2));

    for (const dbInfo of dbsInfo.databases) {
      const db = mongoose.connection.useDb(dbInfo.name).db;
      const collections = await db.listCollections().toArray();
      console.log(`\nDatabase: ${dbInfo.name}`);
      for (const coll of collections) {
        console.log(` - Collection: ${coll.name}, Options: ${JSON.stringify(coll.options || {})}`);
      }
    }
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected");
  }
};

run();
