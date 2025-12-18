const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const Faculty = require("../models/Faculty");

const createFaculty = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("DB connected");

        const existing = await Faculty.findOne({ email: "admin@gct.ac.in" });
        if (existing) {
            console.log("Faculty already exists");
            process.exit();
        }

        const hashedPassword = await bcrypt.hash("Admin@123", 10);

        const faculty = await Faculty.create({
            name: "Admin Faculty",
            email: "admin@gct.ac.in",
            password: hashedPassword,
            role: "faculty"
        });

        console.log("Faculty created successfully:");
        console.log({
            email: faculty.email,
            password: "Admin@123"
        });

        process.exit();
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

createFaculty();
