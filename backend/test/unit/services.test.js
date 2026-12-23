const AuditLog = require('../../models/AuditLog');
const { logAuditEvent } = require('../../services/auditService');
const faceEncryption = require('../../services/encryptionService');
const tokenRevocation = require('../../services/tokenRevocation');
const jwt = require('jsonwebtoken');

jest.mock('../../models/AuditLog');
jest.mock('../../cache/redisClient', () => {
  const mockRedis = {
    setEx: jest.fn().mockResolvedValue('OK'),
    get: jest.fn().mockResolvedValue(null),
    sMembers: jest.fn().mockResolvedValue([]),
    sAdd: jest.fn().mockResolvedValue(1),
    sRem: jest.fn().mockResolvedValue(1),
    del: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(true),
    keys: jest.fn().mockResolvedValue([])
  };
  return {
    getRedisClient: jest.fn().mockReturnValue(mockRedis)
  };
});

describe('Services Unit Tests', () => {
  
  describe('Audit Service', () => {
    test('should log audit event successfully', async () => {
      const saveMock = jest.fn().mockResolvedValue({});
      AuditLog.mockImplementation(() => ({
        save: jest.fn().mockReturnValue(Promise.resolve({}))
      }));

      await logAuditEvent('user-123', 'voter', 'vote_cast', 'election-123', 'Election', {
        headers: { 'user-agent': 'Jest' },
        session: { id: 'session-123' }
      });

      expect(AuditLog).toHaveBeenCalled();
    });
  });

  describe('Face Encoding Encryption Service', () => {
    beforeAll(() => {
      process.env.FACE_ENCODING_ENCRYPTION_KEY = 'ab'.repeat(32); // 64 hex chars = 32 bytes
    });

    test('should reject missing, short, non-hex and 32-character keys (no weak-key fallback)', () => {
      const saved = process.env.FACE_ENCODING_ENCRYPTION_KEY;
      for (const bad of ['', 'a', 'a'.repeat(32), 'g'.repeat(64), 'ab'.repeat(31), 'ab'.repeat(33)]) {
        process.env.FACE_ENCODING_ENCRYPTION_KEY = bad;
        expect(() => faceEncryption.encryptFaceEncoding(Array(128).fill(0.2))).toThrow();
        expect(() => faceEncryption.assertEncryptionConfigured()).toThrow();
      }
      process.env.FACE_ENCODING_ENCRYPTION_KEY = saved;
    });

    test('should encrypt and decrypt face encoding correctly', () => {
      const mockEncoding = Array(128).fill(0.2);
      const encrypted = faceEncryption.encryptFaceEncoding(mockEncoding);
      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe('string');

      const decrypted = faceEncryption.decryptFaceEncoding(encrypted);
      expect(decrypted).toEqual(mockEncoding);
    });

    test('should detect if encoding is encrypted', () => {
      const mockEncoding = Array(128).fill(0.2);
      const encrypted = faceEncryption.encryptFaceEncoding(mockEncoding);
      expect(faceEncryption.isEncrypted(encrypted)).toBe(true);
      expect(faceEncryption.isEncrypted(mockEncoding)).toBe(false);
    });
  });

  describe('Token Revocation Service (MongoDB jti denylist)', () => {
    const RevokedToken = require('../../models/RevokedToken');

    test('should store only the jti and expiry, and report revocation', async () => {
      const token = jwt.sign({ userId: 'user-123', role: 'voter' }, 'secret', { expiresIn: '1h', jwtid: 'jti-123' });
      const payload = jwt.decode(token);
      const upsert = jest.spyOn(RevokedToken, 'updateOne').mockResolvedValue({ acknowledged: true });
      expect(await tokenRevocation.revokeToken(payload, 'logout')).toBe(true);
      const [filter, update] = upsert.mock.calls[0];
      expect(filter).toEqual({ jti: 'jti-123' });
      expect(JSON.stringify(update)).not.toContain(token);
      expect(update.$setOnInsert.expiresAt.getTime()).toBe(payload.exp * 1000);

      jest.spyOn(RevokedToken, 'exists').mockResolvedValue({ _id: 'x' });
      expect(await tokenRevocation.isTokenRevoked('jti-123')).toBe(true);
    });

    test('should propagate lookup failures (callers fail closed)', async () => {
      jest.spyOn(RevokedToken, 'exists').mockRejectedValue(new Error('db down'));
      await expect(tokenRevocation.isTokenRevoked('jti-x')).rejects.toThrow('db down');
    });
  });
});
