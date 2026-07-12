const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const ElectionCommissioner = require("../models/ElectionCommissioner");

const createCommissioner = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("DB connected");

        const existing = await ElectionCommissioner.findOne({ email: "admin@gct.ac.in" });
        if (existing) {
            console.log("Election Commissioner already exists");
            process.exit();
        }

        const hashedPassword = await bcrypt.hash("Admin@123", 10);

        const commissioner = await ElectionCommissioner.create({
            name: "Admin Commissioner",
            email: "admin@gct.ac.in",
            password: hashedPassword,
            role: "commissioner"
        });

        console.log("Election Commissioner created successfully:");
        console.log({
            email: commissioner.email,
            password: "Admin@123"
        });

        process.exit();
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

createCommissioner();
