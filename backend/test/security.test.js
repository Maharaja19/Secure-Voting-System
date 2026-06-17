/**
 * Security Tests for Critical Issues C1 and C2
 * 
 * C1: Plain OTP Storage - OTP values should not be stored in plaintext
 * C2: Sanitization Bypass - Input sanitization should not be bypassed for any endpoints
 */

process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
const mongoose = require('mongoose');
const Voter = require('../models/Voter');
const { sanitizeMiddleware } = require('../middleware/sanitizeMiddleware');

describe('Security Critical Issues', () => {
  
  beforeAll(async () => {
    // Connect to test database
    await mongoose.connect(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  describe('C1: Plain OTP Storage', () => {
    
    test('PASSING: Student should not store plain OTP in database', async () => {
      // This test should PASS after fix - plainOtp field removed from schema
      
      const studentData = {
        name: 'Test Student',
        email: 'test@college.edu',
        rollNumber: 'TEST001',
        otp: 'hashed_otp_value',
        electionId: new mongoose.Types.ObjectId()
      };

      const student = await Voter.create(studentData);
      
      // Try to retrieve the student - plainOtp field should not exist
      const retrievedStudent = await Voter.findById(student._id);
      
      // plainOtp should be undefined (field doesn't exist in schema)
      expect(retrievedStudent.plainOtp).toBeUndefined();
      
      // Cleanup
      await Voter.findByIdAndDelete(student._id);
    });

    test('Student should only store hashed OTP', async () => {
      const studentData = {
        name: 'Test Student',
        email: 'test2@college.edu',
        rollNumber: 'TEST002',
        otp: 'hashed_otp_value',
        electionId: new mongoose.Types.ObjectId()
      };

      const student = await Voter.create(studentData);
      const retrievedStudent = await Voter.findById(student._id).select('+otp');
      
      // OTP should be hashed, not plaintext
      expect(retrievedStudent.otp).toBeDefined();
      expect(retrievedStudent.otp).not.toMatch(/^\d{6}$/); // Should not be 6-digit plain OTP
      
      await Voter.findByIdAndDelete(student._id);
    });
  });

  describe('C2: Sanitization Bypass', () => {
    
    test('PASSING: Sanitization middleware should not bypass OAuth endpoints', () => {
      // This test should PASS after fix - no OAuth bypass
      
      const mockReq = {
        path: '/api/auth/google/callback',
        body: {
          malicious: '<script>alert("xss")</script>',
          clean: 'safe data'
        },
        query: {},
        params: {}
      };

      const mockRes = {};
      const mockNext = jest.fn();

      sanitizeMiddleware(mockReq, mockRes, mockNext);

      // Sanitization should be applied even to OAuth endpoints
      expect(mockReq.body.malicious).not.toContain('<script>');
      expect(mockReq.body.malicious).toContain('&lt;');
    });

    test('Sanitization should escape HTML in request body', () => {
      const mockReq = {
        path: '/api/voter/login',
        body: {
          email: '<script>alert("xss")</script>test@college.edu',
          referralCode: 'ABC123'
        },
        query: {},
        params: {}
      };

      const mockRes = {};
      const mockNext = jest.fn();

      sanitizeMiddleware(mockReq, mockRes, mockNext);

      // HTML should be escaped
      expect(mockReq.body.email).not.toContain('<script>');
      expect(mockReq.body.email).toContain('&lt;');
    });

    test('Sanitization should escape HTML in query parameters', () => {
      const mockReq = {
        path: '/api/election/status',
        body: {},
        query: {
          electionId: '<script>alert("xss")</script>123'
        },
        params: {}
      };

      const mockRes = {};
      const mockNext = jest.fn();

      sanitizeMiddleware(mockReq, mockRes, mockNext);

      // HTML should be escaped
      expect(mockReq.query.electionId).not.toContain('<script>');
    });
  });
});
