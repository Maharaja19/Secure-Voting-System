const mongoose = require('mongoose');
const { commissionerLogin, uploadExcel } = require('../../controllers/commissionerController');
const { voterLogin } = require('../../controllers/voterAuthController');
const { uploadFaceEncoding, verifyFace, checkFaceVerificationStatus } = require('../../controllers/faceController');
const ElectionCommissioner = require('../../models/ElectionCommissioner');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const { logAuditEvent } = require('../../services/auditService');

jest.mock('../../models/ElectionCommissioner');
jest.mock('../../models/Voter');
jest.mock('../../models/Election');
jest.mock('../../services/auditService', () => ({
  logAuditEvent: jest.fn()
}));
jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn(),
  sendRegistrationEmail: jest.fn()
}));
jest.mock('../../utils/smsService', () => ({
  sendOTPSMS: jest.fn()
}));
jest.mock('../../utils/otpGenerator', () => {
  return jest.fn().mockResolvedValue({ otp: '123456', hashedOtp: 'hashed_123456' });
});
jest.mock('../../utils/excelParser', () => {
  return jest.fn().mockReturnValue([
    { Name: 'John Doe', Email: 'john@college.edu', RollNo: 'CS01', Phone: '1234567890', Image: 'john.jpg' }
  ]);
});

describe('Controllers Unit Tests', () => {
  let req, res, next;

  beforeEach(() => {
    req = {
      body: {},
      query: {},
      params: {},
      headers: {},
      ip: '127.0.0.1',
      connection: { remoteAddress: '127.0.0.1' },
      user: { userId: 'faculty-id-123', role: 'faculty' }
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  describe('commissionerLogin', () => {
    test('should fail if faculty not found', async () => {
      req.body = { email: 'wrong@college.edu', password: 'password' };
      ElectionCommissioner.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(null)
      });

      await commissionerLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({ message: 'Election Commissioner not found' });
    });
  });

  describe('voterLogin', () => {
    test('should fail if election code is invalid', async () => {
      req.body = { email: 'student@college.edu', referralCode: 'INVALID' };
      Election.findOne.mockResolvedValue(null);

      await voterLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid election code. Please check and try again.' });
    });

    test('should login view-only if student already voted', async () => {
      req.body = { email: 'student@college.edu', referralCode: 'VALID' };
      const mockElectionId = new mongoose.Types.ObjectId();
      const mockElection = {
        _id: mockElectionId,
        referralCode: 'VALID',
        allowedDomain: 'college.edu',
        name: 'Presidential Election'
      };
      Election.findOne.mockResolvedValue(mockElection);

      const mockStudent = {
        _id: 'student-id-123',
        name: 'Alice',
        email: 'student@college.edu',
        votes: {
          get: jest.fn().mockReturnValue(true)
        }
      };
      Voter.findOne.mockResolvedValue(mockStudent);

      await voterLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        role: 'student',
        user: expect.objectContaining({
          alreadyVoted: true,
          allowViewOnly: true
        })
      }));
    });
  });

  describe('uploadFaceEncoding', () => {
    test('should require student ID and face encoding', async () => {
      req.body = {};
      await uploadFaceEncoding(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    test('should upload encoding if parameters are valid', async () => {
      const studentId = new mongoose.Types.ObjectId().toString();
      const faceEncoding = Array(128).fill(0.1);
      req.body = { studentId, faceEncoding };
      
      const mockStudent = {
        _id: studentId,
        name: 'Alice',
        email: 'alice@college.edu',
        electionId: new mongoose.Types.ObjectId(),
        save: jest.fn().mockResolvedValue(true)
      };
      Voter.findById.mockResolvedValue(mockStudent);
      Election.findOne.mockResolvedValue({ _id: mockStudent.electionId });

      await uploadFaceEncoding(req, res);

      expect(mockStudent.faceEncoding).toEqual(faceEncoding);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('checkFaceVerificationStatus', () => {
    test('should show required if face encoding is registered but not verified', async () => {
      req.user = { userId: 'student-id-123', role: 'student' };
      const mockStudent = {
        _id: 'student-id-123',
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false
      };
      Voter.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue(mockStudent)
      });

      await checkFaceVerificationStatus(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        hasFaceEncoding: true,
        faceVerified: false,
        requiresVerification: true
      }));
    });
  });
});
