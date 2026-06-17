const generateOtp = require('../../utils/otpGenerator');
const generateReferralCode = require('../../utils/referralCode');
const { getUTCNow, formatISTDate } = require('../../utils/timeUtils');
const excelParser = require('../../utils/excelParser');
const { sendOTPEmail, sendRegistrationEmail } = require('../../utils/emailService');
const { sendOTPSMS } = require('../../utils/smsService');

const bcrypt = require('bcryptjs');

jest.mock('nodemailer', () => {
  const mSendMail = jest.fn().mockResolvedValue({ messageId: 'mock-message-id' });
  return {
    createTransport: jest.fn().mockReturnValue({
      sendMail: mSendMail
    })
  };
});

jest.mock('axios');

describe('Utilities Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('OTP Generator', () => {
    test('should generate 6-digit OTP and its correct bcrypt hash', async () => {
      const { otp, hashedOtp } = await generateOtp();
      expect(otp).toMatch(/^\d{6}$/);
      
      const isMatch = await bcrypt.compare(otp, hashedOtp);
      expect(isMatch).toBe(true);
    });
  });

  describe('Referral Code Generator', () => {
    test('should generate referral code with correct prefix and year', () => {
      const prefix = 'TEST';
      const year = new Date().getFullYear();
      const code = generateReferralCode(prefix);

      expect(code.startsWith(`${prefix}-${year}-`)).toBe(true);
      expect(code.split('-').length).toBe(3);
    });
  });

  describe('Time Utils', () => {
    test('should return a current Date object for backend comparisons', () => {
      const now = getUTCNow();
      expect(now).toBeInstanceOf(Date);
    });

    test('should format date to IST representation', () => {
      const testDate = new Date('2026-06-14T12:00:00Z');
      const formatted = formatISTDate(testDate);
      expect(formatted).toBeDefined();
      expect(typeof formatted).toBe('string');
    });
  });

  describe('Excel Parser', () => {
    test('should parse dummy buffer safely', () => {
      const xlsx = require('xlsx');
      jest.spyOn(xlsx, 'read').mockReturnValue({
        SheetNames: ['Sheet1'],
        Sheets: {
          'Sheet1': {}
        }
      });
      jest.spyOn(xlsx.utils, 'sheet_to_json').mockReturnValue([
        { Name: 'John', Email: 'john@test.edu' }
      ]);

      const data = excelParser(Buffer.from([]));
      expect(data).toEqual([{ Name: 'John', Email: 'john@test.edu' }]);
    });
  });

  describe('Email and SMS Service', () => {
    test('should send registration email', async () => {
      const electionDetails = {
        name: 'Presidential Election',
        startTime: new Date(),
        endTime: new Date(),
        resultTime: new Date(),
        allowedDomain: 'test.com',
        posts: []
      };

      const result = await sendRegistrationEmail('john@test.com', 'REF123', 'John Doe', electionDetails);
      const nodemailer = require('nodemailer');
      expect(nodemailer.createTransport().sendMail).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('should send OTP SMS', async () => {
      const axios = require('axios');
      axios.post.mockResolvedValue({ data: { success: true } });
      const electionDetails = { name: 'Presidential Election' };
      
      const success = await sendOTPSMS('1234567890', 'REF123', 'John Doe', electionDetails);
      expect(success.success).toBe(true);
    });
  });
});
