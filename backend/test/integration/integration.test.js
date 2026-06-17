process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const Voter = require('../../models/Voter');
const ElectionCommissioner = require('../../models/ElectionCommissioner');
const Election = require('../../models/Election');

jest.setTimeout(30000);

describe('API Integration Tests', () => {
  let app;
  let testFaculty;
  let testStudent;
  let testElection;
  let facultyToken;
  let studentToken;

  beforeAll(async () => {
    // Load app first
    app = require('../../server');

    // Connect to test database
    await mongoose.connect(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    await Voter.deleteMany({});
    await ElectionCommissioner.deleteMany({});
    await Election.deleteMany({});

    // Create test faculty
    const hashedFacultyPassword = await bcrypt.hash('facultyPass123', 10);
    testFaculty = await ElectionCommissioner.create({
      name: 'Faculty Member',
      email: 'faculty@college.edu',
      password: hashedFacultyPassword,
      role: 'faculty',
      authMethod: 'local'
    });

    facultyToken = jwt.sign(
      { userId: testFaculty._id, role: 'faculty' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );
  }, 30000);

  afterAll(async () => {
    await Voter.deleteMany({});
    await ElectionCommissioner.deleteMany({});
    await Election.deleteMany({});
    await mongoose.connection.close();
  });

  describe('Authentication APIs', () => {
    test('GET /api/auth/me - should get logged in user details', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${facultyToken}`);

      expect(response.status).toBe(200);
      expect(response.body.userId).toBe(testFaculty._id.toString());
    });

    test('POST /api/auth/logout - should log out successfully', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${facultyToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Election & Voter APIs', () => {
    test('POST /api/election/create - should create a new election', async () => {
      const electionData = {
        name: 'Presidential Election 2026',
        description: 'Vote for student council president',
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(), // 1 hour from now
        resultTime: new Date(Date.now() + 7200000).toISOString(), // 2 hours from now
        allowedDomain: 'college.edu',
        posts: [
          {
            postName: 'President',
            candidates: [{ name: 'John Doe' }, { name: 'Jane Smith' }]
          }
        ]
      };

      const response = await request(app)
        .post('/api/election/create')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send(electionData);

      if (response.status !== 201) {
        console.error('Election creation failed. Status:', response.status, 'Body:', response.body);
      }

      expect(response.status).toBe(201);
      expect(response.body.election).toBeDefined();
      expect(response.body.election.name).toBe(electionData.name);
      testElection = response.body.election;
    });

    test('GET /api/voters/:electionId - should deny voter listing to students', async () => {
      // Create student token
      testStudent = await Voter.create({
        name: 'Voter Student',
        email: 'student@college.edu',
        rollNumber: 'ROLL001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceVerified: true
      });

      studentToken = jwt.sign(
        { userId: testStudent._id, role: 'student' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const response = await request(app)
        .get(`/api/voters/${testElection._id}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect(response.status).toBe(403); // Forbidden
    });
  });

  describe('Voting flow APIs', () => {
    test('POST /api/election/vote - should prevent voting with invalid OTP', async () => {
      const response = await request(app)
        .post('/api/election/vote')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          electionId: testElection._id,
          post: 'President',
          candidate: 'John Doe',
          otp: '000000' // wrong OTP
        });

      expect(response.status).toBe(412); // OTP middleware fails
    });

    test('POST /api/election/verify-otp - should successfully verify a correct OTP', async () => {
      const response = await request(app)
        .post('/api/election/verify-otp')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          electionId: testElection._id,
          otp: '123456'
        });

      expect(response.status).toBe(200);
      expect(response.body.valid).toBe(true);
    });

    test('POST /api/election/verify-otp - should fail for incorrect OTP', async () => {
      const response = await request(app)
        .post('/api/election/verify-otp')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          electionId: testElection._id,
          otp: '999999'
        });

      expect(response.status).toBe(412);
    });

    test('GET /api/voter/profile - should return student details including face fields', async () => {
      const response = await request(app)
        .get('/api/voter/profile')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(response.status).toBe(200);
      expect(response.body.studentId).toBe(testStudent._id.toString());
      expect(response.body.faceRegistered).toBe(false);
    });
  });

  describe('Report APIs', () => {
    test('GET /api/election/:electionId/report - should block student from report access', async () => {
      const response = await request(app)
        .get(`/api/election/${testElection._id}/report`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect(response.status).toBe(403);
    });
  });
});
