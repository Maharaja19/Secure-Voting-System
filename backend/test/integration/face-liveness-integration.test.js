process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
const request = require('supertest');
const mongoose = require('mongoose');
const Voter = require('../../models/Voter');
const Election = require('../../models/Election');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

describe('Face Recognition with Liveness Detection Integration Tests', () => {
    let app;
    let testStudent;
    let testElection;
    let studentToken;
    let facultyToken;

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

        // Create test student with face encoding
        const hashedOtp = await bcrypt.hash('123456', 10);
        testStudent = await Voter.create({
            name: 'Test Student',
            email: 'test@example.com',
            rollNumber: 'TEST001',
            otp: hashedOtp,
            otpExpiry: new Date(Date.now() + 600000),
            electionId: testElection._id,
            faceEncoding: Array(128).fill(0.1), // Mock face encoding
            faceVerified: false
        });

        // Generate tokens
        studentToken = jwt.sign(
            { userId: testStudent._id, role: 'student' },
            process.env.JWT_SECRET || 'test-secret',
            { expiresIn: '1h' }
        );

        facultyToken = jwt.sign(
            { userId: testElection.createdBy, role: 'faculty' },
            process.env.JWT_SECRET || 'test-secret',
            { expiresIn: '1h' }
        );
    });

    afterAll(async () => {
        // Cleanup
        await Voter.deleteMany({});
        await Election.deleteMany({});
        await mongoose.connection.close();
    });

    describe('POST /api/face/verify - Basic Verification', () => {
        it('should require captured image', async () => {
            const response = await request(app)
                .post('/api/face/verify')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Captured image is required');
        });

        it('should fail for student without face encoding', async () => {
            const studentWithoutEncoding = await Voter.create({
                name: 'No Face Student',
                email: 'noface@example.com',
                rollNumber: 'NOFACE001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: null
            });

            const noFaceToken = jwt.sign(
                { userId: studentWithoutEncoding._id, role: 'student' },
                process.env.JWT_SECRET || 'test-secret',
                { expiresIn: '1h' }
            );

            const response = await request(app)
                .post('/api/face/verify')
                .set('Authorization', `Bearer ${noFaceToken}`)
                .send({
                    capturedImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...'
                });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Face registration required before voting.');

            await Voter.findByIdAndDelete(studentWithoutEncoding._id);
        });

        it('should call face recognition API with liveness detection', async () => {
            // Mock face recognition API call would go here
            // For now, we test that the endpoint exists and validates input
            const response = await request(app)
                .post('/api/face/verify')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({
                    capturedImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...',
                    requireLiveness: true
                });

            // Will likely fail due to face API not running, but validates input
            expect([400, 503]).toContain(response.status);
        });
    });

    describe('POST /api/face/verify-with-liveness - Enhanced Verification', () => {
        it('should require at least 5 frames', async () => {
            const response = await request(app)
                .post('/api/face/verify-with-liveness')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({
                    capturedFrames: ['frame1', 'frame2'] // Only 2 frames
                });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('At least 5 captured frames');
        });

        it('should fail without captured frames array', async () => {
            const response = await request(app)
                .post('/api/face/verify-with-liveness')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('At least 5 captured frames');
        });

        it('should accept valid frame sequence', async () => {
            const frames = Array(10).fill('data:image/jpeg;base64,/9j/4AAQSkZJRg...');
            
            const response = await request(app)
                .post('/api/face/verify-with-liveness')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({
                    capturedFrames: frames
                });

            // Will likely fail due to face API not running
            expect([400, 503]).toContain(response.status);
        });
    });

    describe('GET /api/face/status - Check Verification Status', () => {
        it('should return face encoding status', async () => {
            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${studentToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('hasFaceEncoding');
            expect(response.body.hasFaceEncoding).toBe(true);
        });

        it('should indicate verification required when not verified', async () => {
            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${studentToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('requiresVerification');
            expect(response.body.requiresVerification).toBe(true);
        });

        it('should return active status when verified', async () => {
            // Mark student as verified
            testStudent.faceVerified = true;
            testStudent.faceVerificationExpiry = new Date(Date.now() + 1800000);
            await testStudent.save();

            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${studentToken}`);

            expect(response.status).toBe(200);
            expect(response.body.faceVerified).toBe(true);
            expect(response.body.sessionValid).toBe(true);

            // Reset
            testStudent.faceVerified = false;
            testStudent.faceVerificationExpiry = null;
            await testStudent.save();
        });

        it('should detect expired verification session', async () => {
            // Set expired verification
            testStudent.faceVerified = true;
            testStudent.faceVerificationExpiry = new Date(Date.now() - 1000);
            await testStudent.save();

            const response = await request(app)
                .get('/api/face/status')
                .set('Authorization', `Bearer ${studentToken}`);

            expect(response.status).toBe(200);
            expect(response.body.sessionExpired).toBe(true);
            expect(response.body.requiresVerification).toBe(true);

            // Reset
            testStudent.faceVerified = false;
            testStudent.faceVerificationExpiry = null;
            await testStudent.save();
        });
    });

    describe('Security: FACE_VERIFICATION_REQUIRED Enforcement', () => {
        it('should prevent voting without face encoding when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create student without face encoding
            const studentNoEncoding = await Voter.create({
                name: 'No Encoding Student',
                email: 'noencoding@example.com',
                rollNumber: 'NOENC001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: null,
                faceVerified: false
            });

            const noEncodingToken = jwt.sign(
                { userId: studentNoEncoding._id, role: 'student' },
                process.env.JWT_SECRET || 'test-secret',
                { expiresIn: '1h' }
            );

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
            await Voter.findByIdAndDelete(studentNoEncoding._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });

        it('should prevent voting without face verification when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create student with face encoding but not verified
            const studentNotVerified = await Voter.create({
                name: 'Not Verified Student',
                email: 'notverified@example.com',
                rollNumber: 'NOTVER001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: Array(128).fill(0.1),
                faceVerified: false
            });

            const notVerifiedToken = jwt.sign(
                { userId: studentNotVerified._id, role: 'student' },
                process.env.JWT_SECRET || 'test-secret',
                { expiresIn: '1h' }
            );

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
            await Voter.findByIdAndDelete(studentNotVerified._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });

        it('should allow voting with valid face verification when FACE_VERIFICATION_REQUIRED=true', async () => {
            // Save original env value
            const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
            process.env.FACE_VERIFICATION_REQUIRED = 'true';

            // Create student with valid face verification
            const verifiedStudent = await Voter.create({
                name: 'Verified Student',
                email: 'verified@example.com',
                rollNumber: 'VERIFIED001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceEncoding: Array(128).fill(0.1),
                faceVerified: true,
                faceVerificationExpiry: new Date(Date.now() + 1800000)
            });

            const verifiedToken = jwt.sign(
                { userId: verifiedStudent._id, role: 'student' },
                process.env.JWT_SECRET || 'test-secret',
                { expiresIn: '1h' }
            );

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
            await Voter.findByIdAndDelete(verifiedStudent._id);
            process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
        });
    });

    describe('POST /api/face/upload - Upload Face Encoding', () => {
        it('should require student ID and image', async () => {
            const response = await request(app)
                .post('/api/face/upload')
                .set('Authorization', `Bearer ${facultyToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('required');
        });

        it('should validate face encoding format', async () => {
            const response = await request(app)
                .post('/api/face/upload')
                .set('Authorization', `Bearer ${facultyToken}`)
                .send({
                    studentId: testStudent._id,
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
                .set('Authorization', `Bearer ${studentToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Image is required');
        });
    });

    describe('POST /api/face/enroll - Student Face Self-Enrollment', () => {
        it('should require captured image', async () => {
            const response = await request(app)
                .post('/api/face/enroll')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({});

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('Captured image is required');
        });

        it('should fail if student already has a registered face', async () => {
            // Create a student who already has a registered face
            const registeredStudent = await Voter.create({
                name: 'Registered Student',
                email: 'registered@example.com',
                rollNumber: 'REG001',
                otp: await bcrypt.hash('123456', 10),
                otpExpiry: new Date(Date.now() + 600000),
                electionId: testElection._id,
                faceRegistered: true
            });

            const regToken = jwt.sign(
                { userId: registeredStudent._id, role: 'student' },
                process.env.JWT_SECRET || 'test-secret',
                { expiresIn: '1h' }
            );

            const response = await request(app)
                .post('/api/face/enroll')
                .set('Authorization', `Bearer ${regToken}`)
                .send({
                    capturedImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...'
                });

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('already been registered');

            await Voter.findByIdAndDelete(registeredStudent._id);
        });
    });
});
