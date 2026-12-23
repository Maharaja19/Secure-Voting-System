process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
// Never send real e-mail from tests (backend/.env contains SMTP credentials).
jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));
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
  let testCommissioner;
  let testVoter;
  let testElection;
  let commissionerToken;
  let voterToken;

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

    // Create test commissioner
    const hashedCommissionerPassword = await bcrypt.hash('commissionerPass123', 10);
    testCommissioner = await ElectionCommissioner.create({
      name: 'Election Commissioner Member',
      email: 'commissioner@college.edu',
      password: hashedCommissionerPassword,
      role: 'commissioner',
      authMethod: 'local'
    });

    const { generateToken } = require('../../config/jwt');
    commissionerToken = generateToken(testCommissioner._id, 'commissioner');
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
        .set('Authorization', `Bearer ${commissionerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.userId).toBe(testCommissioner._id.toString());
    });

    test('POST /api/auth/logout - should log out successfully and revoke that token', async () => {
      // Separate session, so the shared token used by later tests stays valid.
      const { generateToken } = require('../../config/jwt');
      const sessionToken = generateToken(testCommissioner._id, 'commissioner');
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${sessionToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      const after = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${sessionToken}`);
      expect(after.status).toBe(401);
    });
  });

  describe('Election & Voter APIs', () => {
    test('POST /api/election/create - should create a new election', async () => {
      const electionData = {
        name: 'Presidential Election 2026',
        description: 'Vote for voter council president',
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
        .set('Authorization', `Bearer ${commissionerToken}`)
        .send(electionData);

      if (response.status !== 201) {
        console.error('Election creation failed. Status:', response.status, 'Body:', response.body);
      }

      expect(response.status).toBe(201);
      expect(response.body.election).toBeDefined();
      expect(response.body.election.name).toBe(electionData.name);
      testElection = response.body.election;
    });

    test('GET /api/voters/:electionId - should deny voter listing to voters', async () => {
      // Create voter token
      testVoter = await Voter.create({
        name: 'Voter Voter',
        email: 'voter@college.edu',
        rollNumber: 'ROLL001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceVerified: true
      });

      // Voter sessions exist only after OTP verification.
      const { generateToken } = require('../../config/jwt');
      voterToken = generateToken(testVoter._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

      const response = await request(app)
        .get(`/api/voters/${testElection._id}`)
        .set('Authorization', `Bearer ${voterToken}`);

      expect(response.status).toBe(403); // Forbidden
    });
  });

  describe('Voting flow APIs', () => {
    test('POST /api/election/vote - should refuse a voter token not issued after OTP verification', async () => {
      const { generateToken } = require('../../config/jwt');
      const preOtpToken = generateToken(testVoter._id, 'voter');
      const response = await request(app)
        .post('/api/election/vote')
        .set('Authorization', `Bearer ${preOtpToken}`)
        .send({ electionId: testElection._id, post: 'President', candidate: 'John Doe' });

      expect(response.status).toBe(401);
    });

    test('POST /api/voter/login + /api/voter/verify-otp - correct OTP issues a session token', async () => {
      const { sendOTPEmail } = require('../../utils/emailService');
      let sentOtp;
      sendOTPEmail.mockImplementation(async (to, otp) => { sentOtp = otp; return true; });
      const login = await request(app).post('/api/voter/login')
        .send({ email: 'voter@college.edu', referralCode: testElection.referralCode });
      expect(login.status).toBe(200);
      expect(login.body.token).toBeUndefined();
      await new Promise((r) => setTimeout(r, 30));
      expect(sentOtp).toMatch(/^\d{6}$/);

      const response = await request(app)
        .post('/api/voter/verify-otp')
        .send({ challengeId: login.body.challengeId, otp: sentOtp });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
    });

    test('POST /api/voter/verify-otp - should fail for incorrect OTP', async () => {
      const login = await request(app).post('/api/voter/login')
        .send({ email: 'voter@college.edu', referralCode: testElection.referralCode });
      const response = await request(app)
        .post('/api/voter/verify-otp')
        .send({ challengeId: login.body.challengeId, otp: '999999' });

      expect(response.status).toBe(400);
      expect(response.body.token).toBeUndefined();
    });

    test('GET /api/voter/profile - should return voter details including face fields', async () => {
      const response = await request(app)
        .get('/api/voter/profile')
        .set('Authorization', `Bearer ${voterToken}`);

      expect(response.status).toBe(200);
      expect(response.body.voterId).toBe(testVoter._id.toString());
      expect(response.body.faceRegistered).toBe(false);
    });
  });

  describe('Report APIs', () => {
    test('GET /api/election/:electionId/report - should block voter from report access', async () => {
      const response = await request(app)
        .get(`/api/election/${testElection._id}/report`)
        .set('Authorization', `Bearer ${voterToken}`);

      expect(response.status).toBe(403);
    });
  });
});
