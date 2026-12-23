const mongoose = require('mongoose');
const { commissionerLogin, uploadExcel } = require('../../controllers/commissionerController');
const { voterLogin } = require('../../controllers/voterAuthController');
const { uploadFaceEncoding, verifyFace, checkFaceVerificationStatus } = require('../../controllers/faceController');
const ElectionCommissioner = require('../../models/ElectionCommissioner');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const { logAuditEvent } = require('../../services/auditService');

jest.mock('../../models/ElectionCommissioner');
jest.mock('../../services/otpVerification', () => ({
  createLoginChallenge: jest.fn(),
  verifyLoginChallenge: jest.fn()
}));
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
      user: { userId: 'commissioner-id-123', role: 'commissioner' }
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  describe('commissionerLogin', () => {
    test('should fail if commissioner not found', async () => {
      req.body = { email: 'wrong@college.edu', password: 'password' };
      ElectionCommissioner.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue(null)
      });

      await commissionerLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({ message: 'Election Commissioner not found' });
    });
  });

  describe('voterLogin (OTP-first)', () => {
    const otpService = require('../../services/otpVerification');

    test('returns the same generic response for an invalid election code and never a token', async () => {
      req.body = { email: 'voter@college.edu', referralCode: 'INVALID' };
      otpService.createLoginChallenge.mockResolvedValue({ challengeId: 'c'.repeat(43), expiresInSeconds: 600, delivery: null });
      await voterLogin(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(Object.keys(body).sort()).toEqual(['challengeId', 'expiresInSeconds', 'message']);
      expect(body.token).toBeUndefined();
    });

    test('an already-voted (eligible) voter gets the identical response and no token at login', async () => {
      req.body = { email: 'voter@college.edu', referralCode: 'VALID' };
      otpService.createLoginChallenge.mockResolvedValue({
        challengeId: 'd'.repeat(43), expiresInSeconds: 600,
        delivery: { email: 'voter@college.edu', otp: '123456', voterName: 'Alice', electionName: 'E' }
      });
      await voterLogin(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(body.token).toBeUndefined();
      expect(body.user).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain('123456');
    });
  });

  describe('uploadFaceEncoding', () => {
    test('should require voter ID and face encoding', async () => {
      req.body = {};
      await uploadFaceEncoding(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    test('should upload encoding if parameters are valid', async () => {
      const voterId = new mongoose.Types.ObjectId().toString();
      const faceEncoding = Array(128).fill(0.1);
      req.body = { voterId, faceEncoding };
      // Real JWT user ids are ObjectIds; the ownership check rejects anything else.
      req.user = { userId: new mongoose.Types.ObjectId().toString(), role: 'commissioner' };
      
      const mockVoter = {
        _id: voterId,
        name: 'Alice',
        email: 'alice@college.edu',
        electionId: new mongoose.Types.ObjectId(),
        save: jest.fn().mockResolvedValue(true)
      };
      Voter.findById.mockResolvedValue(mockVoter);
      Election.findOne.mockResolvedValue({ _id: mockVoter.electionId });

      await uploadFaceEncoding(req, res);

      // Ownership is checked against the authenticated commissioner.
      expect(Election.findOne).toHaveBeenCalledWith({ _id: mockVoter.electionId, createdBy: req.user.userId });
      expect(mockVoter.faceEncoding).toEqual(faceEncoding);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('checkFaceVerificationStatus', () => {
    test('should show required if face encoding is registered but not verified', async () => {
      req.user = { userId: 'voter-id-123', role: 'voter' };
      const mockVoter = {
        _id: 'voter-id-123',
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false
      };
      Voter.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue(mockVoter)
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
