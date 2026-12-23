process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
// Biometric templates are always encrypted (Phase 1); tests need a synthetic key.
// 64 hex chars (32 bytes), synthetic, test-only.
process.env.FACE_ENCODING_ENCRYPTION_KEY = '5e'.repeat(32);
// Never send real e-mail from tests.
jest.mock('../../utils/emailService', () => ({
    sendOTPEmail: jest.fn().mockResolvedValue(true),
    sendRegistrationEmail: jest.fn().mockResolvedValue(true),
    sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));
const request = require('supertest');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

describe('Face Recognition with Liveness Detection Integration Tests', () => {
    let app;
    let testVoter;
    let testElection;
    let voterToken;
    let commissionerToken;

    beforeAll(async () => {
        // Load app first to initialize environment variables
        app = require('../../server');

        // Connect to test database
        await mongoose.connect(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test', {
            useNewUrlParser: true,
            useUnifiedTopology: true
        });

        // Cleanup before creating
        await Voter.deleteMany({});
        await Election.deleteMany({});

        // Create test election
        testElection = await Election.create({
            name: 'Test Election',
            description: 'Test election for face verification',
            startTime: new Date(),
            endTime: new Date(Date.now() + 86400000),
            resultTime: new Date(Date.now() + 86400000 + 3600000),
            allowedDomain: 'example.com',
            referralCode: 'REF-LIVENESS-999',
            posts: [
                {
                    postName: 'President',
                    candidates: [{ name: 'Candidate 1' }, { name: 'Candidate 2' }]
                }
            ],
            createdBy: new mongoose.Types.ObjectId()
        });

        // Create test voter with face encoding
        const hashedOtp = await bcrypt.hash('123456', 10);
        testVoter = await Voter.create({
            name: 'Test Voter',
            email: 'test@example.com',
            rollNumber: 'TEST001',
            otp: hashedOtp,
            otpExpiry: new Date(Date.now() + 600000),
            electionId: testElection._id,
            faceEncoding: Array(128).fill(0.1), // Mock face encoding
            faceVerified: false
        });

        // Generate tokens
        voterToken = require('../../config/jwt').generateToken(testVoter._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

        commissionerToken = require('../../config/jwt').generateToken(testElection.createdBy, 'commissioner');
    });

    afterAll(async () => {
        // Cleanup
        await Voter.deleteMany({});
        await Election.deleteMany({});
        await mongoose.connection.close();
    });

    describe('POST /api/face/verify - single frame (no longer establishes verification)', () => {
        it('should refuse single-frame verification without calling the ML service', async () => {
            const response = await request(app)
                .post('/api/face/verify')
                .set('Authorization', `Bearer ${voterToken}`)
                .send({ capturedImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...' });

            expect(response.status).toBe(400);
            expect(response.body.requiresLiveness).toBe(true);
            expect(response.body.verified).toBe(false);
        });

        it('should refuse a liveness challenge for a voter without a registered face', async () => {
            const voterWithoutEncoding = await Voter.create({
                name: 'No Face Voter',
                email: 'noface@example.com',
                rollNumber: 'NOFACE001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: null
            });
            const noFaceToken = require('../../config/jwt').generateToken(voterWithoutEncoding._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

            const response = await request(app)
                .post('/api/face/liveness-challenge')
                .set('Authorization', `Bearer ${noFaceToken}`);

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Face registration required before voting.');

            await Voter.findByIdAndDelete(voterWithoutEncoding._id);
        });
    });

    describe('POST /api/face/verify-with-liveness - Challenge-response verification', () => {
        const registerFace = () => Voter.updateOne({ _id: testVoter._id }, { $set: { faceRegistered: true } });

        it('should require a server-issued liveness challenge', async () => {
            const response = await request(app)
                .post('/api/face/verify-with-liveness')
                .set('Authorization', `Bearer ${voterToken}`)
                .send({ capturedFrames: Array.from({ length: 12 }, (_, i) => `f${i}`) });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('valid liveness challenge');
        });

        it('should require between 12 and 40 frames', async () => {
            await registerFace();
            const ch = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${voterToken}`);
            expect(ch.status).toBe(200);
            const response = await request(app)
                .post('/api/face/verify-with-liveness')
                .set('Authorization', `Bearer ${voterToken}`)
                .send({ challengeId: ch.body.challengeId, capturedFrames: ['frame1', 'frame2'] });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Between 12 and 40 captured frames');
        });

        it('should fail closed (503) when the ML service is not configured', async () => {
            await registerFace();
            const saved = process.env.ML_SERVICE_TOKEN;
            delete process.env.ML_SERVICE_TOKEN;
            try {
                const ch = await request(app).post('/api/face/liveness-challenge').set('Authorization', `Bearer ${voterToken}`);
                const frames = Array.from({ length: 12 }, (_, i) => `data:image/jpeg;base64,INTEG${Date.now()}${i}`);
                const response = await request(app)
                    .post('/api/face/verify-with-liveness')
                    .set('Authorization', `Bearer ${voterToken}`)
                    .send({ challengeId: ch.body.challengeId, capturedFrames: frames });

                expect(response.status).toBe(503);
                const after = await Voter.findById(testVoter._id);
                expect(after.faceVerified).toBe(false);
            } finally {
                if (saved !== undefined) process.env.ML_SERVICE_TOKEN = saved;
            }
        });
    });

    describe('GET /api/face/status - Check Verification Status', () => {
        it('should return face encoding status', async () => {
            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('hasFaceEncoding');
            expect(response.body.hasFaceEncoding).toBe(true);
        });

        it('should indicate verification required when not verified', async () => {
            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('requiresVerification');
            expect(response.body.requiresVerification).toBe(true);
        });

        it('should return active status when verified', async () => {
            // Mark voter as verified
            testVoter.faceVerified = true;
            testVoter.faceVerificationExpiry = new Date(Date.now() + 1800000);
            await testVoter.save();

            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(200);
            expect(response.body.faceVerified).toBe(true);
            expect(response.body.sessionValid).toBe(true);

            // Reset
            testVoter.faceVerified = false;
            testVoter.faceVerificationExpiry = null;
            await testVoter.save();
        });

        it('should detect expired verification session', async () => {
            // Set expired verification
            testVoter.faceVerified = true;
            testVoter.faceVerificationExpiry = new Date(Date.now() - 1000);
            await testVoter.save();

            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(200);
            expect(response.body.sessionExpired).toBe(true);
            expect(response.body.requiresVerification).toBe(true);

            // Reset
            testVoter.faceVerified = false;
            testVoter.faceVerificationExpiry = null;
            await testVoter.save();
        });
    });

    describe('Security: FACE_VERIFICATION_REQUIRED Enforcement', () => {
        it('should prevent voting without face encoding when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create voter without face encoding
            const voterNoEncoding = await Voter.create({
                name: 'No Encoding Voter',
                email: 'noencoding@example.com',
                rollNumber: 'NOENC001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: null,
                faceVerified: false
            });

            const noEncodingToken = require('../../config/jwt').generateToken(voterNoEncoding._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

            const response = await request(app)
                .post('/api/election/vote')
                .set('Authorization', `Bearer ${noEncodingToken}`)
                .send({
                    electionId: testElection._id,
                    post: 'President',
                    candidate: 'Candidate 1',
                    otp: '123456'
                });

            // Should fail with 403
            expect(response.status).toBe(403);
            expect(response.body.message).toContain('Face verification is mandatory');

            // Cleanup
            await Voter.findByIdAndDelete(voterNoEncoding._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });

        it('should prevent voting without face verification when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create voter with face encoding but not verified
            const voterNotVerified = await Voter.create({
                name: 'Not Verified Voter',
                email: 'notverified@example.com',
                rollNumber: 'NOTVER001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: Array(128).fill(0.1),
                faceVerified: false
            });

            const notVerifiedToken = require('../../config/jwt').generateToken(voterNotVerified._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

            const response = await request(app)
                .post('/api/election/vote')
                .set('Authorization', `Bearer ${notVerifiedToken}`)
                .send({
                    electionId: testElection._id,
                    post: 'President',
                    candidate: 'Candidate 1',
                    otp: '123456'
                });

            // Should fail with 403
            expect(response.status).toBe(403);
            expect(response.body.message).toContain('Face verification required');

            // Cleanup
            await Voter.findByIdAndDelete(voterNotVerified._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });

        it('should allow voting with valid face verification when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create voter with valid face verification
            const verifiedVoter = await Voter.create({
                name: 'Verified Voter',
                email: 'verified@example.com',
                rollNumber: 'VERIFIED001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: Array(128).fill(0.1),
                faceVerified: true,
                faceVerificationExpiry: new Date(Date.now() + 1800000)
            });

            const verifiedToken = require('../../config/jwt').generateToken(verifiedVoter._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

            const response = await request(app)
                .post('/api/election/vote')
                .set('Authorization', `Bearer ${verifiedToken}`)
                .send({
                    electionId: testElection._id,
                    post: 'President',
                    candidate: 'Candidate 1',
                    otp: '123456'
                });

            // Should succeed (200 or other non-403 status)
            expect(response.status).not.toBe(403);

            // Cleanup
            await Voter.findByIdAndDelete(verifiedVoter._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });
    });

    describe('POST /api/face/upload - Upload Face Encoding', () => {
        it('should require voter ID and image', async () => {
            const response = await request(app)
                .post('/api/face/upload')
                .set('Authorization', `Bearer ${commissionerToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('required');
        });

        it('should validate face encoding format', async () => {
            const response = await request(app)
                .post('/api/face/upload')
                .set('Authorization', `Bearer ${commissionerToken}`)
                .send({
                    voterId: testVoter._id,
                    faceEncoding: [1, 2, 3] // Invalid length
                });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('array of 128 numbers');
        });
    });

    describe('POST /api/face/generate-encoding - Generate Encoding', () => {
        it('should require image', async () => {
            const response = await request(app)
                .post('/api/face/generate-encoding')
                // Commissioner-only endpoint since Phase 1 (voters receive 403).
                .set('Authorization', `Bearer ${commissionerToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Image is required');
        });
    });

    describe('POST /api/face/enroll - Voter Face Self-Enrollment', () => {
        it('should require captured image', async () => {
            const response = await request(app)
                .post('/api/face/enroll')
                .set('Authorization', `Bearer ${voterToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Captured image is required');
        });

        it('should fail if voter already has a registered face', async () => {
            // Create a voter who already has a registered face
            const registeredVoter = await Voter.create({
                name: 'Registered Voter',
                email: 'registered@example.com',
                rollNumber: 'REG001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceRegistered: true
            });

            const regToken = require('../../config/jwt').generateToken(registeredVoter._id, 'voter', { electionId: String(testElection._id), otpVerified: true });

            const response = await request(app)
                .post('/api/face/enroll')
                .set('Authorization', `Bearer ${regToken}`)
                .send({
                    capturedImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...'
                });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('already been registered');

            await Voter.findByIdAndDelete(registeredVoter._id);
        });
    });
});
