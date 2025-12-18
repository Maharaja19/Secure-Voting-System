# 🗳️ Secure College E-Voting System (MERN Backend)

A secure, role-based **College E-Voting System backend** built using the **MERN stack (MongoDB, Express, Node.js)**.  
This system enables colleges to conduct **transparent, time-bound, OTP-secured elections** with **faculty-controlled administration** and **student-restricted voting**.

This project is designed with **real-world security, scalability, and interview readiness** in mind.

---

## 📌 Project Objective

To design and implement a **secure digital voting platform** where:

- Faculty members act as **election administrators**
- Students can **vote only if eligible**
- Voting is **restricted by time, domain, OTP, and one-vote rule**
- Election results are **automatically calculated and published only at the correct time**

---

## 🚀 Key Features

### 👨‍🏫 Faculty (Admin)
- Faculty registration & login (email + password)
- Create elections with:
  - Election name
  - Posts & candidates
  - Voting start & end time
  - Result publish time
  - Allowed email domain (e.g. `gct.ac.in`)
- Automatic **unique referral code generation** per election
- Upload student voter list via **Excel file**
- Full control over election lifecycle

---

### 👨‍🎓 Students (Voters)
- Login using:
  - College email ID
  - Referral code
  - Eligibility verified from uploaded Excel data
- View election status (Upcoming / Ongoing / Results)
- Vote **only during voting window**
- OTP-based secure voting
- One student → **only one vote**
- Cannot re-vote or reuse OTP

---

## 🔐 Security Design (Core Strength)

This project emphasizes **backend-enforced security**, not frontend trust.

### Security Layers
- JWT-based authentication
- Role-based authorization (Faculty / Student)
- Email domain validation
- Referral code based election isolation
- OTP used **only during voting**
- OTP stored as **hashed value**
- Time-based voting enforcement
- One-vote-per-student enforced at DB level
- MongoDB indexes to prevent duplicates

---

## 🧠 Architecture Overview

Client (Postman / React)
↓
Routes (Express)
↓
Auth Middleware (JWT)
↓
Role Middleware (Faculty / Student)
↓
Business Middleware (Time / OTP)
↓
Controllers
↓
MongoDB (Mongoose Models)

yaml
Copy code

---

## 🛠 Tech Stack

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose

### Security
- JWT (jsonwebtoken)
- bcryptjs (password & OTP hashing)

### Utilities
- Multer (Excel file upload)
- XLSX (Excel parsing)
- dotenv (environment variables)

---

## 📁 Project Structure

backend/
├── controllers/
│ ├── facultyController.js
│ ├── studentController.js
│ └── electionController.js
│
├── models/
│ ├── Faculty.js
│ ├── Student.js
│ ├── Election.js
│ └── Vote.js
│
├── routes/
│ ├── facultyRoutes.js
│ ├── studentRoutes.js
│ └── electionRoutes.js
│
├── middleware/
│ ├── authMiddleware.js
│ ├── roleMiddleware.js
│ ├── otpMiddleware.js
│ └── timeMiddleware.js
│
├── utils/
│ ├── referralCode.js
│ ├── excelParser.js
│ └── otpGenerator.js
│
├── config/
│ └── db.js
│
├── server.js
├── package.json
├── .env
└── README.md

yaml
Copy code

---

## ⚙️ Environment Configuration

Create a `.env` file in the backend root:

```env
PORT=5000
NODE_ENV=development

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_strong_jwt_secret
JWT_EXPIRES_IN=1d
⚠️ .env is intentionally excluded from GitHub for security.

▶️ Running the Project
1️⃣ Install Dependencies
bash
Copy code
npm install
2️⃣ Start the Server
bash
Copy code
npm run dev
3️⃣ Expected Output
arduino
Copy code
MongoDB Connected
Server running on port 5000
🧪 API Flow Summary
Faculty
POST /api/faculty/login

POST /api/election/create

POST /api/faculty/upload (Excel upload)

Student
POST /api/student/login

POST /api/election/vote

Public / Read
GET /api/election/:id/status

GET /api/election/:id/results

🗂️ Excel Upload Format
Faculty uploads an Excel file with columns:

nginx
Copy code
Name | Email | RollNumber
Only students:

Matching allowed email domain

Present in Excel

Linked to the election

are allowed to vote.

📊 Voting Logic Summary
markdown
Copy code
Student Login
   ↓
JWT Issued
   ↓
Voting Request
   ↓
Check:
  - Role = student
  - Election time window
  - OTP validity
  - Has not voted
   ↓
Vote Stored
   ↓
Candidate count incremented
   ↓
OTP invalidated
⚠️ Security Note (npm audit)
The project uses the xlsx (SheetJS) library for server-side Excel parsing.

At the time of development, npm audit reports known vulnerabilities with no available fix.

Since:

Excel upload is restricted to authenticated faculty

Parsing is done server-side only

The risk is documented and accepted, following real-world industry practice.

🎯 Learning Outcomes

By building this project, I learned:

Real-world MERN backend architecture

Secure authentication & authorization design

OTP-based voting systems

Time-based access control

MongoDB schema design & indexing

Middleware-driven business logic

API design suitable for production systems

👨‍💻 Author
Maharaja
BE Computer Science & Engineering
Backend / MERN Stack Learner